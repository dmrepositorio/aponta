import { assertNoActiveIssue } from './issue-delivery';
import { RepositoryCreationAccess } from './repository-creation-access';
import { GithubDestinations } from './github-destinations';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { TicketGithubLinksService } from './ticket-github-links.service';
import {
  repositorySegment,
  technicalRepositoryName,
} from './technical-repository';

const newDelivery = z.strictObject({
  typeId: z.string().min(1).max(128),
  specialty: repositorySegment.optional(),
});
const customerFields = { id: true, name: true, acronym: true } as const;

async function ticketContext(db: Prisma.TransactionClient, ticketId: string) {
  const ticket = await db.ticket.findUnique({
    where: { id: ticketId },
    select: {
      serviceDeskId: true,
      commercialOrganization: { select: customerFields },
      requester: { select: { organization: { select: customerFields } } },
    },
  });
  if (!ticket) throw new NotFoundException();
  return {
    serviceDeskId: ticket.serviceDeskId,
    organization:
      ticket.commercialOrganization ?? ticket.requester.organization,
  };
}

const savedFields = {
  githubOwner: true,
  githubRepository: true,
} as const;
function savedDestination(
  row: Prisma.TicketTechnicalDeliveryGetPayload<{ select: typeof savedFields }>,
) {
  const { githubOwner: owner, githubRepository: repository } = row;
  return owner && repository ? { owner, repository } : null;
}
export async function destinationTarget(
  db: Prisma.TransactionClient,
  ticketId: string,
  id: string,
) {
  const { organization, serviceDeskId } = await ticketContext(db, ticketId);
  if (!organization?.acronym)
    throw new ConflictException('Confira o cliente e o acrônimo da entrega.');
  const delivery = await db.ticketTechnicalDelivery.findFirst({
    where: { ticketId, id, organizationId: organization.id },
    select: {
      ...savedFields,
      repositoryName: true,
      specialty: true,
      typeId: true,
      type: {
        select: {
          active: true,
          prefix: true,
          aliases: true,
          templateRepository: true,
        },
      },
    },
  });
  if (!delivery) throw new NotFoundException();
  const { type, specialty, repositoryName } = delivery;
  if (
    !type.active ||
    technicalRepositoryName(
      type.prefix,
      organization.acronym,
      specialty ?? undefined,
    ) !== repositoryName
  )
    throw new ConflictException(
      'O tipo ou o acrônimo da entrega mudou. Confira a entrega.',
    );
  return {
    organizationId: organization.id,
    serviceDeskId,
    repositoryName,
    typeId: delivery.typeId,
    acronym: organization.acronym,
    type,
    specialty,
    saved: savedDestination(delivery),
  };
}

@Injectable()
export class TechnicalDeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TicketGithubLinksService,
    private readonly github: GithubDestinations,
    private readonly creation: RepositoryCreationAccess,
  ) {}

  async read(ticketId: string, user: CurrentUserPayload) {
    const canManage = await this.access.management(ticketId, user);
    const { organization } = await ticketContext(this.prisma, ticketId);
    const types = await this.prisma.developmentType.findMany({
      select: {
        id: true,
        name: true,
        prefix: true,
        aliases: true,
        active: true,
        templateRepository: user.role === 'ADMIN',
      },
      orderBy: { name: 'asc' },
    });
    const deliveries = organization
      ? await this.prisma.ticketTechnicalDelivery.findMany({
          where: { ticketId, organizationId: organization.id },
          select: {
            id: true,
            typeName: true,
            repositoryName: true,
            ...savedFields,
          },
          orderBy: { createdAt: 'asc' },
        })
      : [];
    const destinationsEnabled = canManage && this.github.available();
    return {
      canManage,
      destinationsEnabled,
      canConfigure: user.role === 'ADMIN',
      organization,
      types,
      deliveries: deliveries.map((row) => ({
        id: row.id,
        typeName: row.typeName,
        repositoryName: row.repositoryName,
        destination: destinationsEnabled ? savedDestination(row) : null,
      })),
    };
  }

  async destination(
    ticketId: string,
    id: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    if (!(await this.access.management(ticketId, user)))
      throw new ForbiddenException();
    const target = await destinationTarget(this.prisma, ticketId, id);
    const creation = await this.creation.option(ticketId, user);
    const result = await this.github.resolve(target, body, creation);
    // A autorização e a entrega podem ter mudado durante a consulta externa.
    return this.access.write(ticketId, user, async (tx) => {
      const current = await destinationTarget(tx, ticketId, id);
      if (
        !this.github.available() ||
        JSON.stringify(target) !== JSON.stringify(current)
      )
        throw new ConflictException(
          'A entrega mudou durante a consulta. Atualize e tente novamente.',
        );
      const { owner, repository } = result;
      // A resolução automática não pode contornar a conferência da criação privada.
      const pending = await tx.repositoryReservation.findFirst({
        where: {
          owner,
          name: (repository ?? target.repositoryName).toLowerCase(),
          state: { not: 'linked' },
        },
      });
      if (pending) {
        const canResume =
          creation === 'available' &&
          pending.userId === user.id &&
          pending.deliveryId === id &&
          pending.ticketId === ticketId &&
          pending.organizationId === target.organizationId;
        return {
          ...result,
          repository: null,
          repositories: [],
          creation: 'pending',
          ...(canResume && { confirmationId: pending.confirmationId }),
        };
      }
      if (repository) {
        if (
          target.saved &&
          (owner !== target.saved.owner ||
            repository !== target.saved.repository)
        )
          await assertNoActiveIssue(tx, ticketId, id);
        const updated =
          await tx.$executeRaw`UPDATE "TicketTechnicalDelivery" SET "githubOwner"=${owner},"githubRepository"=${repository}
         WHERE "id"=${id} AND "ticketId"=${ticketId} AND "organizationId"=${target.organizationId}`;
        if (updated !== 1) throw new NotFoundException();
      }
      return result;
    });
  }
  async create(ticketId: string, body: unknown, user: CurrentUserPayload) {
    const parsed = newDelivery.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira o tipo e a especialidade.');
    const { typeId, specialty } = parsed.data;
    return this.access.write(ticketId, user, async (tx) => {
      const { organization } = await ticketContext(tx, ticketId);
      if (!organization?.acronym)
        throw new ConflictException(
          'Defina o cliente e cadastre seu acrônimo antes de adicionar uma entrega.',
        );
      const type = await tx.developmentType.findFirst({
        where: { id: typeId, active: true },
      });
      if (!type)
        throw new NotFoundException('Tipo de desenvolvimento indisponível.');
      const name = technicalRepositoryName(
        type.prefix,
        organization.acronym,
        specialty,
      );
      const [created] = await tx.$queryRaw<
        { id: string; typeName: string; repositoryName: string }[]
      >`
    INSERT INTO "TicketTechnicalDelivery" ("id","ticketId","organizationId","typeId","typeName","specialty","repositoryName","createdById")
    VALUES (gen_random_uuid()::text,${ticketId},${organization.id},${typeId},${type.name},${specialty ?? null},${name},${user.id})
    ON CONFLICT ("ticketId","repositoryName") DO NOTHING
    RETURNING "id","typeName","repositoryName"
   `;
      if (!created)
        throw new ConflictException(
          'Já existe uma entrega com esse destino neste chamado.',
        );
      return created;
    });
  }

  async remove(ticketId: string, deliveryId: string, user: CurrentUserPayload) {
    return this.access.write(ticketId, user, async (tx) => {
      const { organization } = await ticketContext(tx, ticketId);
      if (!organization) throw new NotFoundException();
      const unfinished = await tx.repositoryReservation.findFirst({
        where: {
          ticketId,
          deliveryId,
          organizationId: organization.id,
          state: { in: ['pending', 'created'] },
        },
        select: { id: true },
      });
      if (unfinished)
        throw new ConflictException(
          'Conclua o vínculo do repositório antes de remover a entrega.',
        );
      await assertNoActiveIssue(tx, ticketId, deliveryId);
      const deleted = await tx.ticketTechnicalDelivery.deleteMany({
        where: { ticketId, id: deliveryId, organizationId: organization.id },
      });
      if (deleted.count !== 1) throw new NotFoundException();
      return { id: deliveryId };
    });
  }
}
