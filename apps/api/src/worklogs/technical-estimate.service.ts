import { applyTechnicalDeadline } from './technical-deadline';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { DEFAULT_GROUP_KEY } from '../permission-groups/default-permission-groups';
import { PrismaService } from '../prisma/prisma.service';
import { DeskAccess } from '../service-desks/desk-access';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';

const revisionFields = {
  minutes: true,
  previousMinutes: true,
  authorName: true,
  reason: true,
  previousDeadline: true,
  resolveDeadline: true,
  createdAt: true,
} as const;
const estimateFields = {
  minutes: true,
  startedAt: true,
  history: { select: revisionFields, orderBy: { id: 'asc' } },
} as const;

function validateMinutes(minutes: number) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 525600)
    throw new BadRequestException(
      'A estimativa deve ter entre 1 minuto e 1 ano.',
    );
}

@Injectable()
export class TechnicalEstimateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly scope: ScopeAccess,
    private readonly desks: DeskAccess,
  ) {}

  private async scopedTicket(ticketId: string, user: CurrentUserPayload) {
    if (!this.flags.isEnabled('technical-estimates'))
      throw new NotFoundException();
    if (user.role === Role.CLIENT || user.role === Role.CLIENT_MASTER)
      throw new ForbiddenException();
    const [ticketWhere, deskWhere, actor] = await Promise.all([
      this.scope.ticketWhere(user),
      this.scope.serviceDeskWhere(user),
      this.desks.resolve(user),
    ]);
    // O escopo de solicitante ou de organização não concede acesso ao histórico técnico.
    if (
      (actor.scope !== 'ALL' && actor.scope !== 'ASSIGNED') ||
      (Object.keys(ticketWhere).length > 0 && !ticketWhere.serviceDesk)
    )
      throw new ForbiddenException();
    return {
      where: { id: ticketId, AND: [ticketWhere, { serviceDesk: deskWhere }] },
      actor,
    };
  }

  private async hasManagerProfile(
    db: Prisma.TransactionClient,
    user: CurrentUserPayload,
  ) {
    if (!this.flags.isRbacPermissionOnly())
      return user.role === Role.AGENT_MASTER;
    // A chave do grupo permanece estável caso o nome seja alterado.
    const link = {
      permissionGroup: { defaultKey: DEFAULT_GROUP_KEY[Role.AGENT_MASTER] },
    };
    return !!(await db.user.findFirst({
      where: {
        id: user.id,
        active: true,
        OR: [
          { permissionGroupLinks: { some: link } },
          { technicalGroup: { permissionGroupLinks: { some: link } } },
        ],
      },
      select: { id: true },
    }));
  }

  private async load(
    db: Prisma.TransactionClient,
    access: Awaited<ReturnType<TechnicalEstimateService['scopedTicket']>>,
    user: CurrentUserPayload,
  ) {
    const ticket = await db.ticket.findFirst({
      where: access.where,
      select: {
        agentId: true,
        serviceDeskId: true,
        resolveDeadline: true,
        serviceDesk: {
          select: {
            listedGroupsOnly: true,
            agents: { where: { id: user.id }, select: { id: true } },
            agentGroups: {
              select: {
                members: { where: { id: user.id }, select: { id: true } },
              },
            },
          },
        },
        technicalEstimate: { select: estimateFields },
      },
    });
    if (!ticket) throw new NotFoundException('Chamado não encontrado.');
    assertListedAgentMayMutate({
      desk: ticket.serviceDesk,
      user,
      actor: access.actor,
    });
    return ticket;
  }

  private async consumption(ticketId: string) {
    // O pré-apontamento é rascunho. Só sua conversão gera esforço contabilizado.
    const totals = await this.prisma.worklog.groupBy({
      by: ['approvalStatus'],
      where: { ticketId, voidedAt: null },
      _sum: { minutes: true },
    });
    let consumedMinutes = 0;
    let pendingMinutes = 0;
    for (const { approvalStatus, _sum } of totals) {
      if (approvalStatus === 'REJECTED') continue;
      const minutes = _sum.minutes ?? 0;
      consumedMinutes += minutes;
      if (approvalStatus === 'PENDING') pendingMinutes += minutes;
    }
    return { consumedMinutes, pendingMinutes };
  }

  async read(ticketId: string, user: CurrentUserPayload) {
    const ticket = await this.load(
      this.prisma,
      await this.scopedTicket(ticketId, user),
      user,
    );
    const estimate = ticket.technicalEstimate;
    return {
      ...(await this.consumption(ticketId)),
      minutes: estimate?.minutes ?? null,
      startedAt: estimate?.startedAt ?? null,
      history: estimate?.history ?? [],
      resolveDeadline: ticket.resolveDeadline,
      canCreate: !estimate && ticket.agentId === user.id,
      canRevise:
        !!estimate && (await this.hasManagerProfile(this.prisma, user)),
    };
  }

  create(ticketId: string, user: CurrentUserPayload, minutes: number) {
    return this.save(ticketId, user, minutes, null);
  }

  async revise(
    ticketId: string,
    user: CurrentUserPayload,
    minutes: number,
    reason: string,
  ) {
    if (typeof reason !== 'string' || !reason.trim())
      throw new BadRequestException('Justifique a revisão da estimativa.');
    return this.save(ticketId, user, minutes, reason.trim());
  }

  private async save(
    ticketId: string,
    user: CurrentUserPayload,
    minutes: number,
    reason: string | null,
  ) {
    validateMinutes(minutes);
    const access = await this.scopedTicket(ticketId, user);
    return this.prisma.$transaction(async (db) => {
      // Não bloquear uma linha de outro cliente. Após adquirir a trava, reler a
      // atribuição e a previsão para que só a primeira gravação possa vencer.
      const visible = await db.ticket.findFirst({
        where: access.where,
        select: { id: true },
      });
      if (!visible) throw new NotFoundException('Chamado não encontrado.');
      await db.$queryRaw(
        Prisma.sql`SELECT id FROM "Ticket" WHERE id = ${ticketId} FOR NO KEY UPDATE`,
      );
      const ticket = await this.load(db, access, user);
      const estimate = ticket.technicalEstimate;
      if (reason === null) {
        if (ticket.agentId !== user.id)
          throw new ForbiddenException(
            'Somente o responsável pode informar a estimativa inicial.',
          );
        if (estimate)
          throw new ConflictException('Estimativa inicial já registrada.');
      } else {
        if (!(await this.hasManagerProfile(db, user)))
          throw new ForbiddenException(
            'A revisão exige Gerente de Atendimento.',
          );
        if (!estimate)
          throw new ConflictException('Ainda não há estimativa inicial.');
      }
      const author = await db.user.findFirst({
        where: { id: user.id, active: true },
        select: { name: true },
      });
      if (!author) throw new ForbiddenException();
      const resolveDeadline = estimate?.startedAt
        ? await applyTechnicalDeadline(
            db,
            ticketId,
            ticket.serviceDeskId,
            estimate.startedAt,
            minutes,
          )
        : ticket.resolveDeadline;
      const history = {
        create: {
          minutes,
          previousMinutes: estimate?.minutes ?? null,
          authorId: user.id,
          authorName: author.name,
          reason,
          previousDeadline: ticket.resolveDeadline,
          resolveDeadline,
        },
      };
      if (estimate)
        return db.technicalEstimate.update({
          where: { ticketId },
          data: { minutes, history },
          select: estimateFields,
        });
      return db.technicalEstimate.create({
        data: {
          ticketId,
          minutes,
          originalDeadline: ticket.resolveDeadline,
          history,
        },
        select: estimateFields,
      });
    });
  }
}
