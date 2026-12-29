import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, Ticket, TicketPriority } from '@prisma/client';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { ticketDescriptionFields } from './ticket-description-fields';
import {
  assertListedTicketMutation,
  FOREIGN_KEY_VIOLATION,
  TicketOperationContext,
} from './ticket-operation-context';
import { buildSlaOverrides, calculateSla } from './ticket-sla';

/**
 * Updates ticket fields. If `priority` changes, SLA deadlines are
 * recalculated from the ticket's ORIGINAL `createdAt` (not from the
 * moment of the update) — see report for rationale.
 */
export async function updateTicket(
  ctx: TicketOperationContext,
  id: string,
  dto: UpdateTicketDto,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);
  await assertListedTicketMutation(ctx, existing.serviceDeskId, currentUser);

  const ticketChanges: Prisma.TicketUpdateInput = {};
  if (dto.title !== undefined) {
    ticketChanges.title = dto.title;
  }
  if (dto.description !== undefined) {
    Object.assign(ticketChanges, ticketDescriptionFields(dto.description));
  }
  const priorityChanged =
    dto.priority !== undefined && dto.priority !== existing.priority;
  if (priorityChanged) {
    ticketChanges.priority = dto.priority;
    const [serviceDesk, businessHours, holidays] = await Promise.all([
      ctx.prisma.serviceDesk.findUnique({
        where: { id: existing.serviceDeskId },
        select: {
          slaCriticalResponseHours: true,
          slaCriticalResolveHours: true,
          slaHighResponseHours: true,
          slaHighResolveHours: true,
          slaMediumResponseHours: true,
          slaMediumResolveHours: true,
          slaLowResponseHours: true,
          slaLowResolveHours: true,
        },
      }),
      ctx.prisma.businessHour.findMany({
        where: { serviceDeskId: existing.serviceDeskId },
      }),
      ctx.prisma.holiday.findMany({
        where: { serviceDeskId: existing.serviceDeskId },
      }),
    ]);
    const { responseDeadline, resolveDeadline } = calculateSla(
      existing.createdAt,
      dto.priority as TicketPriority,
      businessHours,
      holidays,
      serviceDesk ? buildSlaOverrides(serviceDesk) : undefined,
    );
    ticketChanges.responseDeadline = responseDeadline;
    ticketChanges.resolveDeadline = resolveDeadline;
  }

  // GH-710: update e audit numa transação; sem audit o update é desfeito.
  const ticket = await ctx.prisma.$transaction(async (tx) => {
    if (priorityChanged && ctx.flags?.isEnabled('technical-estimates')) {
      // A revisão e o primeiro início usam a mesma trava. Não gravar de volta
      // um prazo antigo se outra operação acabou de definir o vencimento.
      await tx.$queryRaw`SELECT id FROM "Ticket" WHERE id = ${id} FOR NO KEY UPDATE`;
      const estimate = await tx.technicalEstimate.findUnique({
        where: { ticketId: id },
        select: { startedAt: true },
      });
      if (estimate?.startedAt) delete ticketChanges.resolveDeadline;
    }
    const updated = await tx.ticket.update({
      where: { id },
      data: ticketChanges,
    });
    if (priorityChanged) {
      await tx.ticketAudit.create({
        data: {
          action: 'PRIORITY_CHANGED',
          prevVal: existing.priority,
          newVal: dto.priority as string,
          ticketId: id,
          userId: currentUser.id,
        },
      });
    }
    return updated;
  });

  return ticket;
}

export async function assignTicket(
  ctx: TicketOperationContext,
  id: string,
  agentId: string,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);
  await assertListedTicketMutation(ctx, existing.serviceDeskId, currentUser);

  try {
    // GH-710: update e audit numa transação; evento só sai após o commit.
    const ticket = await ctx.prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id },
        data: { agentId },
        include: { agent: { select: { email: true } } },
      });
      await tx.ticketAudit.create({
        data: {
          action: 'ASSIGNED',
          prevVal:
            (existing as Ticket & { agentId?: string | null }).agentId ?? null,
          newVal: agentId,
          ticketId: id,
          userId: currentUser.id,
        },
      });
      return updated;
    });
    ctx.eventEmitter.emit('ticket.assigned', {
      ticket,
      agentEmail: ticket.agent?.email,
    });
    return ticket;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === FOREIGN_KEY_VIOLATION
    ) {
      throw new BadRequestException(
        `Invalid agentId: user ${agentId} does not exist`,
      );
    }
    throw error;
  }
}

/**
 * Tira o atendente do chamado (#708). É uma ação própria, e não `agentId` vazio no
 * assign, porque o DTO do assign exige UUID e no futuro um agente de IA vai chamar
 * esta ação pela API (decisão do dono na #498). Respeita a mesma trava de mesa
 * restrita do assign. Não emite `ticket.assigned`: esse evento manda e-mail ao
 * atendente atribuído, e aqui não há ninguém. Chamado já sem atendente não grava
 * nem audita, pelo mesmo motivo da troca para a mesma mesa.
 */
export async function unassignTicket(
  ctx: TicketOperationContext,
  id: string,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);
  await assertListedTicketMutation(ctx, existing.serviceDeskId, currentUser);
  if (!existing.agentId) {
    return existing;
  }

  // GH-710: update e audit numa transação; sem audit o update é desfeito.
  return ctx.prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.update({
      where: { id },
      data: { agentId: null },
    });
    await tx.ticketAudit.create({
      data: {
        action: 'UNASSIGNED',
        prevVal: existing.agentId,
        newVal: null,
        ticketId: id,
        userId: currentUser.id,
      },
    });
    return ticket;
  });
}

/**
 * Moves a ticket to a different service desk (department). A no-op
 * (no DB write, no audit row) when the target desk is the same as the
 * current one, to avoid noisy audit entries on no-change submits.
 */
export async function changeTicketServiceDesk(
  ctx: TicketOperationContext,
  id: string,
  serviceDeskId: string,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  // GH-710: confere visibilidade antes de qualquer leitura de campo sensível.
  const existing = await ctx.findOne(id, currentUser);

  if (existing.serviceDeskId === serviceDeskId) {
    return existing;
  }

  const targetDesk = await ctx.prisma.serviceDesk.findUnique({
    where: { id: serviceDeskId },
  });
  if (!targetDesk) {
    throw new BadRequestException(
      `Invalid serviceDeskId: service desk ${serviceDeskId} does not exist`,
    );
  }

  const initialStage = await ctx.prisma.ticketStage.findFirst({
    where: { serviceDeskId, isInitial: true },
    select: { id: true },
  });

  // GH-710: update e audit numa transação; sem audit o update é desfeito.
  return ctx.prisma.$transaction(async (tx) => {
    const ticket = await tx.ticket.update({
      where: { id },
      data: { serviceDeskId, stageId: initialStage?.id ?? null },
    });
    await tx.ticketAudit.create({
      data: {
        action: 'SERVICE_DESK_CHANGED',
        prevVal: existing.serviceDeskId,
        newVal: serviceDeskId,
        ticketId: id,
        userId: currentUser.id,
      },
    });
    return ticket;
  });
}

/**
 * Returns the full audit trail for a ticket, oldest first, with the
 * acting user's name attached for display.
 */
export async function findTicketAudits(
  ctx: TicketOperationContext,
  id: string,
  currentUser: CurrentUserPayload,
) {
  // A trilha interna respeita a visibilidade do detalhe nos dois modos de permissão.
  const ticket = await ctx.findOne(id, currentUser);
  const sections = (
    ticket as Ticket & {
      serviceDesk?: { ticketSections?: { key: string; enabled: boolean }[] };
    }
  ).serviceDesk?.ticketSections;
  const staff = [Role.AGENT, Role.AGENT_MASTER, Role.ADMIN] as Role[];
  if (
    !staff.includes(currentUser.role) ||
    (sections?.length &&
      !sections.some((section) => section.key === 'HISTORY' && section.enabled))
  ) {
    throw new NotFoundException(`Ticket with ID ${id} not found`);
  }

  return ctx.prisma.ticketAudit.findMany({
    where: { ticketId: id },
    orderBy: { createdAt: 'asc' },
    include: { user: { select: { name: true } } },
  });
}

export async function updateTicketParent(
  ctx: TicketOperationContext,
  id: string,
  parentProtocol: string | null | undefined,
  currentUser: CurrentUserPayload,
) {
  await ctx.findOne(id, currentUser); // checks permissions

  if (!parentProtocol) {
    // Disconnect
    return ctx.prisma.ticket.update({
      where: { id },
      data: { parentTicketId: null },
    });
  }

  const parent = await ctx.prisma.ticket.findUnique({
    where: { protocol: parentProtocol.toUpperCase() },
  });

  if (!parent) {
    throw new NotFoundException(`Parent ticket '${parentProtocol}' not found`);
  }

  if (parent.id === id) {
    throw new ForbiddenException('A ticket cannot be its own parent');
  }

  // Cyclic check: Is the parent actually a child (or sub-child) of this ticket?
  // A simple 1-level check is usually enough for basic helpdesk, but let's check recursively if needed
  // Assuming max depth is low, we can fetch parents upwards.
  let currentParentId = parent.parentTicketId;
  while (currentParentId) {
    if (currentParentId === id) {
      throw new ForbiddenException(
        'Cyclic relationship detected. This parent is already your child/descendant.',
      );
    }
    const ancestor = await ctx.prisma.ticket.findUnique({
      where: { id: currentParentId },
      select: { parentTicketId: true },
    });
    currentParentId = ancestor?.parentTicketId || null;
  }

  return ctx.prisma.ticket.update({
    where: { id },
    data: { parentTicketId: parent.id },
  });
}
