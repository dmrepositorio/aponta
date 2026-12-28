import { NotFoundException } from '@nestjs/common';
import { Prisma, Role, Ticket, TicketStatus } from '@prisma/client';
import { isTicketBilled } from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  deskActorFor,
  TicketOperationContext,
} from './ticket-operation-context';
import { decorateWithSlaStatus } from './ticket-sla';
import {
  allowedStatusesFor,
  StatusDeskPolicy,
} from './ticket-status-transitions';

const customerSelect = { acronym: true, name: true } as const;

function internalReader(role: Role) {
  return (
    role === Role.ADMIN || role === Role.AGENT || role === Role.AGENT_MASTER
  );
}

async function scopedTicketAccess(
  ctx: TicketOperationContext,
  user: CurrentUserPayload,
  ticket: Ticket,
  scope: Prisma.TicketWhereInput,
) {
  const matches = await ctx.prisma.ticket.count({
    where: { id: ticket.id, AND: [scope] },
  });
  if (!matches) return false;

  // A empresa do solicitante pode ser outra. Só carregar a empresa comercial
  // após confirmar acesso total ou por mesa, nunca por solicitante ou organização.
  if (
    internalReader(user.role) &&
    (Object.keys(scope).length === 0 || scope.serviceDesk)
  ) {
    const commercialOrganization = ticket.commercialOrganizationId
      ? await ctx.prisma.organization.findUnique({
          where: { id: ticket.commercialOrganizationId },
          select: customerSelect,
        })
      : null;
    Object.assign(ticket, { commercialOrganization });
  }
  return true;
}

export async function findTicketDetail(
  ctx: TicketOperationContext,
  id: string,
  currentUser: CurrentUserPayload,
): Promise<Ticket> {
  const permissionScope = ctx.scope?.isPermissionOnly() ? ctx.scope : null;
  const ticket = await ctx.prisma.ticket.findUnique({
    where: { id },
    include: {
      commercialOrganization:
        !permissionScope && internalReader(currentUser.role)
          ? { select: customerSelect }
          : false,
      requester: { select: { organizationId: true } },
      parentTicket: {
        select: { id: true, protocol: true, title: true, status: true },
      },
      subTickets: {
        select: { id: true, protocol: true, title: true, status: true },
      },
      serviceDesk: {
        select: {
          id: true,
          name: true,
          displayName: true,
          allowCrossDeskInteraction: true,
          allowCancelTicket: true,
          allowAddSlaHours: true,
          allowPauseResumeSla: true,
          allowReopenUnbilled: true,
          allowReopenBilled: true,
          evaluationEnabled: true,
          slaControlEnabled: true,
          listedGroupsOnly: true,
          ticketSections: {
            select: { key: true, enabled: true, sortOrder: true },
            orderBy: { sortOrder: 'asc' },
          },
          priorities: {
            select: {
              ticketPriority: true,
              enabled: true,
              label: true,
              sortOrder: true,
            },
            orderBy: { sortOrder: 'asc' },
          },
          agents: { where: { id: currentUser.id }, select: { id: true } },
          agentGroups: {
            select: {
              members: {
                where: { id: currentUser.id },
                select: { id: true },
              },
            },
          },
        },
      },
      stage: {
        select: {
          id: true,
          name: true,
          isInitial: true,
          isFinal: true,
          transitionsFrom: {
            select: {
              toStage: {
                select: {
                  id: true,
                  name: true,
                  isFinal: true,
                  position: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!ticket) {
    throw new NotFoundException(`Ticket with ID ${id} not found`);
  }

  let isAuthorized = false;

  if (permissionScope) {
    // Flag ligada: o mesmo escopo do findAll (ScopeResolver), aplicado ao chamado pedido.
    isAuthorized = await scopedTicketAccess(
      ctx,
      currentUser,
      ticket,
      await permissionScope.ticketWhere(currentUser),
    );
  } else if (currentUser.role === Role.ADMIN) {
    isAuthorized = true;
  } else if (currentUser.role === Role.CLIENT) {
    isAuthorized = ticket.requesterId === currentUser.id;
  } else if (currentUser.role === Role.CLIENT_MASTER) {
    isAuthorized =
      ticket.requesterId === currentUser.id ||
      (!!currentUser.organizationId &&
        (ticket as Ticket & { requester?: any; serviceDesk?: any }).requester
          ?.organizationId === currentUser.organizationId);
  } else if (
    currentUser.role === Role.AGENT ||
    currentUser.role === Role.AGENT_MASTER
  ) {
    const desk = (ticket as Ticket & { requester?: any; serviceDesk?: any })
      .serviceDesk;
    isAuthorized =
      desk?.agents?.length > 0 ||
      desk?.agentGroups?.some(
        (g: { members?: { id: string }[] }) => (g.members?.length ?? 0) > 0,
      ) ||
      desk?.allowCrossDeskInteraction === true;
  }

  if (!isAuthorized) {
    throw new NotFoundException(`Ticket with ID ${id} not found`);
  }

  // GH-494: antes de apagar agents/agentGroups da mesa, calcula as transições que o PATCH aceitaria.
  const allowedStatuses = (await ctx.transitionAccess.canViewAllowedStatuses(
    currentUser,
  ))
    ? await allowedStatusesForReader(ctx, ticket, currentUser)
    : undefined;

  delete (ticket as Ticket & { requester?: any }).requester;
  const desk = (
    ticket as Ticket & {
      serviceDesk?: { agents?: unknown; agentGroups?: unknown };
    }
  ).serviceDesk;
  if (desk) {
    delete desk.agents;
    delete desk.agentGroups;
  }

  const withNextStages = ticket as Ticket & {
    stage?: {
      transitionsFrom?: {
        toStage: {
          id: string;
          name: string;
          isFinal: boolean;
          position: number;
        };
      }[];
    };
    nextStages?: {
      id: string;
      name: string;
      isFinal: boolean;
      position: number;
    }[];
  };
  withNextStages.nextStages =
    withNextStages.stage?.transitionsFrom?.map((item) => item.toStage) ?? [];

  if (allowedStatuses) {
    (withNextStages as { allowedStatuses?: TicketStatus[] }).allowedStatuses =
      allowedStatuses;
  }

  return decorateWithSlaStatus(withNextStages);
}

/** allowedStatuses do GET: a mesma regra do changeStatus (ticket-status-transitions.ts). */
export async function allowedStatusesForReader(
  ctx: TicketOperationContext,
  ticket: Ticket & { serviceDesk?: unknown },
  currentUser: CurrentUserPayload,
): Promise<TicketStatus[]> {
  const desk = (ticket.serviceDesk ?? null) as StatusDeskPolicy | null;
  const canReopen = await ctx.transitionAccess.canReopenClosed(currentUser);
  const canReleasePending =
    await ctx.transitionAccess.canReleasePendingApproval(currentUser);
  let billed = false;
  if (desk && ticket.status === TicketStatus.CLOSED && canReopen) {
    const worklogs = await ctx.prisma.worklog.findMany({
      where: { ticketId: ticket.id, voidedAt: null },
      select: { billable: true, valuationType: true, value: true },
    });
    billed = isTicketBilled(worklogs);
  }
  return allowedStatusesFor({
    desk,
    user: currentUser,
    from: ticket.status,
    billed,
    canReopen,
    canReleasePending,
    deskActor: await deskActorFor(ctx, currentUser),
  });
}
