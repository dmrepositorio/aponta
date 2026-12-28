import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma, Ticket, TicketPriority, TicketStatus } from '@prisma/client';
import { lockCommercialLink } from './commercial-creation-link';
import {
  assertDeskAllowsOpen,
  deskActorFromRole,
  isDeskUsableBy,
} from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ticketDescriptionFields } from './ticket-description-fields';
import {
  deskActorFor,
  FOREIGN_KEY_VIOLATION,
  TicketOperationContext,
  UNIQUE_CONSTRAINT_VIOLATION,
} from './ticket-operation-context';
import {
  isProtocolConflict,
  MAX_PROTOCOL_RETRY_ATTEMPTS,
  nextSequenceNumber,
  PROTOCOL_SEQUENCE_WIDTH,
} from './ticket-protocol';
import { buildSlaOverrides, calculateSla } from './ticket-sla';

async function resolveTicketOpening(
  ctx: TicketOperationContext,
  dto: CreateTicketDto,
  user: CurrentUserPayload,
) {
  const requesterId = user.id;
  const actor = (await deskActorFor(ctx, user)) ?? deskActorFromRole(user);
  const selectedCompany = dto.commercialOrganizationId;
  if (
    selectedCompany !== undefined &&
    !(await ctx.commercialAccess?.permits(user, actor))
  ) {
    throw new ForbiddenException('Você não pode definir a empresa comercial.');
  }
  let priority = dto.priority ?? TicketPriority.MEDIUM;
  let serviceDeskId = dto.serviceDeskId;

  if (dto.catalogItemId) {
    const catalogItem = await ctx.prisma.serviceCatalogItem.findUnique({
      where: { id: dto.catalogItemId },
    });
    if (catalogItem && catalogItem.isActive) {
      priority = catalogItem.defaultPriority;
      serviceDeskId = catalogItem.defaultServiceDeskId;
    }
  }

  const createdAt = new Date();
  const [serviceDesk, businessHours, holidays, requester] = await Promise.all([
    ctx.prisma.serviceDesk.findUnique({
      where: { id: serviceDeskId },
      include: {
        priorities: true,
        agents: { select: { id: true } },
        agentGroups: { include: { members: { select: { id: true } } } },
        stages: {
          where: { isInitial: true },
          take: 1,
          select: { id: true },
        },
      },
    }),
    ctx.prisma.businessHour.findMany({
      where: { serviceDeskId: serviceDeskId },
    }),
    ctx.prisma.holiday.findMany({
      where: { serviceDeskId: serviceDeskId },
    }),
    ctx.prisma.user.findUnique({
      where: { id: requesterId },
      select: {
        name: true,
        email: true,
        phone: true,
        extension: true,
        organizationId: true,
      },
    }),
  ]);
  if (!serviceDesk) {
    throw new BadRequestException(
      'Invalid serviceDeskId: service desk does not exist',
    );
  }
  assertDeskAllowsOpen({
    desk: serviceDesk,
    user,
    requester: requester ?? {
      name: '',
      email: '',
      phone: null,
      extension: null,
    },
    catalogItemId: dto.catalogItemId,
    semCatalogo: dto.semCatalogo,
    priority,
    resourceGroup: dto.resourceGroup,
    attachmentCount: dto.attachmentCount ?? 0,
    actor,
  });
  if (
    selectedCompany !== undefined &&
    !isDeskUsableBy(serviceDesk, user, actor)
  ) {
    throw new ForbiddenException(
      'Você não tem acesso para criar tickets nesta mesa.',
    );
  }
  return {
    actor,
    selectedCompany,
    priority,
    serviceDeskId,
    serviceDesk,
    businessHours,
    holidays,
    requester,
    createdAt,
  };
}

/**
 * Generates the next protocol number for the given year (e.g.
 * AP-2026-0001) and creates the ticket in the SAME database transaction
 * used to derive it, then relies on the DB-level unique constraint on
 * `protocol` as the final race-safety backstop; see the class-level
 * comment in the report for the full explanation of what this proves
 * and what it doesn't.
 *
 * Sequence derivation: the next number is derived from the HIGHEST
 * existing protocol for the year (`findFirst` ordered by `protocol`
 * desc), not from a `count()` of rows for the year. A count-based
 * derivation breaks the moment any row for that year is deleted (manual
 * DB cleanup, a future soft/hard-delete feature, failed test teardown,
 * etc.): the count drops below the highest sequence number already
 * issued, so every subsequent create() would recompute the same
 * already-used protocol, hit P2002, retry, recompute the SAME wrong
 * number again, and eventually exhaust MAX_PROTOCOL_RETRY_ATTEMPTS —
 * permanently bricking ticket creation for that year. Deriving from the
 * max surviving protocol is immune to gaps: it always resumes counting
 * from the highest number ever issued, regardless of what was deleted
 * in between.
 *
 * `orderBy: { protocol: 'desc' }` sorts numerically-equivalently here
 * ONLY because the numeric suffix is zero-padded to a FIXED width (4
 * digits, see `PROTOCOL_SEQUENCE_WIDTH` below) and the `AP-<year>-`
 * prefix has a fixed length too — so all protocols for a given year are
 * equal-length strings and lexicographic (string) descending order
 * matches numeric descending order. If the sequence within a year ever
 * needed a 5th digit, `String(n).padStart(4, '0')` would silently
 * overflow to a 5-character suffix (e.g. "10000"), which would sort
 * BEFORE "9999" lexicographically ("1..." < "9..."), breaking the
 * string-sort assumption. `MAX_SAFE_SEQUENCE` below guards against that
 * by throwing rather than silently emitting a protocol that could
 * mis-sort or duplicate an existing row.
 */
export async function createTicket(
  ctx: TicketOperationContext,
  dto: CreateTicketDto,
  user: CurrentUserPayload,
): Promise<Ticket> {
  const {
    actor,
    selectedCompany,
    priority,
    serviceDeskId,
    serviceDesk,
    businessHours,
    holidays,
    requester,
    createdAt,
  } = await resolveTicketOpening(ctx, dto, user);
  // Depois das checagens de acesso e da mesa, antes de gravar (GH-368).
  const descriptionFields = ticketDescriptionFields(dto.description);
  const slaEnabled = serviceDesk.slaControlEnabled !== false;
  const { responseDeadline, resolveDeadline } = slaEnabled
    ? calculateSla(
        createdAt,
        priority,
        businessHours,
        holidays,
        buildSlaOverrides(serviceDesk),
      )
    : { responseDeadline: null, resolveDeadline: null };
  const year = createdAt.getUTCFullYear();
  const yearPrefix = `AP-${year}-`;

  let lastError: any;
  for (let attempt = 0; attempt < MAX_PROTOCOL_RETRY_ATTEMPTS; attempt++) {
    try {
      return await ctx.prisma.$transaction(async (tx) => {
        if (selectedCompany !== undefined) {
          await lockCommercialLink(
            tx,
            user,
            actor,
            selectedCompany,
            serviceDeskId,
            dto.catalogItemId,
          );
        }
        const highest = await tx.ticket.findFirst({
          where: { protocol: { startsWith: yearPrefix } },
          orderBy: { protocol: 'desc' },
        });
        const nextNumber = nextSequenceNumber(highest?.protocol, yearPrefix);
        const protocol = `${yearPrefix}${String(nextNumber).padStart(PROTOCOL_SEQUENCE_WIDTH, '0')}`;

        const ticket = await tx.ticket.create({
          data: {
            protocol,
            title: dto.title,
            ...descriptionFields,
            serviceDeskId: serviceDeskId,
            requesterId: user.id,
            commercialOrganizationId:
              selectedCompany ?? requester?.organizationId ?? null,
            status: serviceDesk.defaultOpenStatus ?? TicketStatus.OPEN,
            stageId: serviceDesk.stages[0]?.id,
            priority,
            responseDeadline,
            resolveDeadline,
            resourceGroup: dto.resourceGroup,
          },
          include: {
            requester: { select: { email: true } },
          },
        });

        ctx.eventEmitter.emit('ticket.created', {
          ticket,
          requesterEmail: ticket.requester?.email,
        });

        return ticket;
      });
    } catch (error) {
      lastError = error;
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_CONSTRAINT_VIOLATION &&
        isProtocolConflict(error)
      ) {
        // Another concurrent request committed the protocol we tried to
        // use first. Retry: the next attempt's findFirst() will observe
        // the just-committed row as the new highest and pick the
        // following number. Kept as the concurrency safety net — this
        // fix only changes HOW the sequence number is derived, not this
        // retry-on-collision backstop.
        continue;
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === FOREIGN_KEY_VIOLATION
      ) {
        throw new BadRequestException(
          'Invalid serviceDeskId: service desk does not exist',
        );
      }
      throw error;
    }
  }

  throw new BadRequestException(
    'Could not generate a unique ticket protocol after multiple attempts',
    { cause: lastError as Error },
  );
}
