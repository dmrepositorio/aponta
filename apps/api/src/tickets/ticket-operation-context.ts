import { AgendaAccess } from '../agenda/agenda-access';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { CommercialCreationAccess } from './commercial-creation-access';
import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Role, Ticket } from '@prisma/client';
import { MaskAccess } from '../comments/mask-access';
import { ScopeAccess } from '../core/security/scope-access';
import { TenantHelper } from '../core/security/tenant.helper';
import { PrismaService } from '../prisma/prisma.service';
import { DeskAccess } from '../service-desks/desk-access';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { TicketTransitionAccess } from './ticket-transition-access';

export const UNIQUE_CONSTRAINT_VIOLATION = 'P2002';
export const FOREIGN_KEY_VIOLATION = 'P2003';

/**
 * Dependências das operações de chamado (`ticket-*.ts`). O `TicketsService` monta este objeto no
 * construtor com os próprios campos, então o clone do `withTransaction` entrega às operações o
 * cliente da transação e o emissor que adia os eventos para depois do commit (#605).
 */
export interface TicketOperationContext {
  prisma: PrismaService;
  eventEmitter: EventEmitter2;
  maskAccess: MaskAccess;
  transitionAccess: TicketTransitionAccess;
  // Opcionais pelo mesmo motivo do construtor do service: specs sem a flag montam sem eles.
  deskAccess?: DeskAccess;
  scope?: ScopeAccess;
  flags?: FeatureFlagsService;
  permissions?: PermissionsService;
  agendaAccess?: AgendaAccess;
  commercialAccess?: CommercialCreationAccess;
  logger: Logger;
  /** O `findOne` do próprio service: `remove` e `updateParent` conferem a visibilidade por ele. */
  findOne(id: string, currentUser: CurrentUserPayload): Promise<Ticket>;
}

export async function loadTicketDeskPolicy(
  ctx: TicketOperationContext,
  serviceDeskId: string,
) {
  return ctx.prisma.serviceDesk.findUnique({
    where: { id: serviceDeskId },
    include: {
      agents: { select: { id: true } },
      agentGroups: { include: { members: { select: { id: true } } } },
    },
  });
}

export async function assertListedTicketMutation(
  ctx: TicketOperationContext,
  serviceDeskId: string,
  currentUser: CurrentUserPayload,
): Promise<void> {
  const desk = await loadTicketDeskPolicy(ctx, serviceDeskId);
  if (!desk) return;
  assertListedAgentMayMutate({
    desk,
    user: currentUser,
    actor: await deskActorFor(ctx, currentUser),
  });
}

/** Escopo de chamados: pelo ScopeAccess (flag ligada = permissoes) ou, sem ele, pelo perfil. */
export function ticketWhereFor(
  ctx: TicketOperationContext,
  user: CurrentUserPayload,
) {
  return ctx.scope
    ? ctx.scope.ticketWhere(user)
    : TenantHelper.getTicketWhere(user);
}

/** Ator da politica de mesas (DeskAccess); sem ele, `undefined` e a politica decide pelo perfil. */
export function deskActorFor(
  ctx: TicketOperationContext,
  user: CurrentUserPayload,
) {
  return ctx.deskAccess?.resolve(user);
}

// Repete a política de PermissionsGuard nas leituras opcionais dentro da listagem.
export async function canReadIndicator(
  ctx: TicketOperationContext,
  user: CurrentUserPayload,
  permission: 'CREATE_EDIT_WORKLOGS' | 'VIEW_ALL_SCHEDULES',
) {
  if (
    user.role === Role.ADMIN &&
    ctx.flags &&
    !ctx.flags.isRbacPermissionOnly()
  )
    return true;
  return (await ctx.permissions?.hasPermission(user.id, permission)) ?? false;
}
