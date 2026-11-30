import {
  Prisma,
  Role,
  TicketPriority,
  TicketStatus,
  type ServiceDesk,
  type ServiceDeskPriority,
  type User,
} from '@prisma/client';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';

/**
 * Lote 2d do tracker #523 (#548): o que a politica de mesas precisa saber de quem age,
 * resolvido em um unico lugar (DeskAccess). Flag `rbac-permission-only` desligada: sai do
 * perfil (`deskActorFromRole`). Ligada: so de permissoes.
 */
export type DeskScope = 'ALL' | 'ASSIGNED' | 'ORGANIZATION' | 'NONE';
export interface DeskActor {
  /** Abre mesa de uso interno e mesa so para atendentes (USE_INTERNAL_SERVICE_DESKS). */
  canUseInternalDesks: boolean;
  /** Alcance sobre mesas: todas, as em que atua, as da organizacao ou nenhum. */
  scope: DeskScope;
}

export type DeskOpenContext = Pick<
  ServiceDesk,
  | 'active'
  | 'acceptingNewTickets'
  | 'internalUse'
  | 'openByAgentsOnly'
  | 'catalogRequiredOnOpen'
  | 'requireRequesterName'
  | 'requireRequesterEmail'
  | 'requireRequesterPhone'
  | 'requireRequesterExtension'
  | 'requireResourceGroup'
  | 'requireAttachments'
  | 'listedGroupsOnly'
  | 'unlistedCanCreateTicket'
> & {
  priorities?: Pick<ServiceDeskPriority, 'ticketPriority' | 'enabled'>[];
  agents?: { id: string }[];
  agentGroups?: { members?: { id: string }[] }[];
};

export function assertDeskAllowsOpen(params: {
  desk: DeskOpenContext;
  user: CurrentUserPayload;
  requester: Pick<User, 'name' | 'email' | 'phone' | 'extension'>;
  catalogItemId?: string;
  semCatalogo?: boolean;
  priority?: TicketPriority;
  resourceGroup?: string;
  attachmentCount: number;
  actor?: DeskActor;
}): void {
  const { desk, user, requester } = params;
  const actor = params.actor ?? deskActorFromRole(user);

  if (!desk.active) {
    throw new BadRequestException('Esta mesa está inativa.');
  }
  if (!desk.acceptingNewTickets) {
    throw new BadRequestException(
      'Esta mesa não está recebendo novos tickets.',
    );
  }
  if (desk.internalUse && !actor.canUseInternalDesks) {
    throw new ForbiddenException('Esta mesa é de uso interno.');
  }
  if (desk.openByAgentsOnly && !actor.canUseInternalDesks) {
    throw new ForbiddenException(
      'Somente atendentes podem abrir tickets nesta mesa.',
    );
  }
  if (params.semCatalogo && params.catalogItemId) {
    throw new BadRequestException(
      'semCatalogo não pode ser combinado com um item do catálogo.',
    );
  }
  if (
    desk.catalogRequiredOnOpen &&
    !params.catalogItemId &&
    !params.semCatalogo
  ) {
    throw new BadRequestException(
      'O item do catálogo é obrigatório nesta mesa.',
    );
  }
  if (params.priority && desk.priorities) {
    const row = desk.priorities.find(
      (p) => p.ticketPriority === params.priority,
    );
    if (row && !row.enabled) {
      throw new BadRequestException(
        'Esta prioridade não está habilitada nesta mesa.',
      );
    }
  }
  if (desk.requireRequesterName && !requester.name?.trim()) {
    throw new BadRequestException(
      'O nome do solicitante é obrigatório nesta mesa.',
    );
  }
  if (desk.requireRequesterEmail && !requester.email?.trim()) {
    throw new BadRequestException(
      'O e-mail do solicitante é obrigatório nesta mesa.',
    );
  }
  if (desk.requireRequesterPhone && !requester.phone?.trim()) {
    throw new BadRequestException(
      'O telefone do solicitante é obrigatório nesta mesa.',
    );
  }
  if (desk.requireRequesterExtension && !requester.extension?.trim()) {
    throw new BadRequestException(
      'O ramal do solicitante é obrigatório nesta mesa.',
    );
  }
  if (desk.requireResourceGroup && !params.resourceGroup?.trim()) {
    throw new BadRequestException(
      'O grupo de recurso é obrigatório nesta mesa.',
    );
  }
  if (desk.requireAttachments && params.attachmentCount < 1) {
    throw new BadRequestException('Anexos são obrigatórios nesta mesa.');
  }

  // So quem atua nas proprias mesas (escopo ASSIGNED) fica preso a lista; ADMIN e cliente passam.
  if (desk.listedGroupsOnly && actor.scope === 'ASSIGNED') {
    const listed = isUserListedOnDesk(desk, user.id);
    if (!listed && !desk.unlistedCanCreateTicket) {
      throw new ForbiddenException(
        'Você não tem acesso para criar tickets nesta mesa.',
      );
    }
  }
}

export function isUserListedOnDesk(
  desk: Pick<DeskOpenContext, 'agents' | 'agentGroups'>,
  userId: string,
): boolean {
  if (desk.agents?.some((a) => a.id === userId)) return true;
  return Boolean(
    desk.agentGroups?.some((g) => g.members?.some((m) => m.id === userId)),
  );
}

export function isTicketBilled(
  worklogs: {
    billable: boolean;
    valuationType: string;
    value: number | null;
  }[],
): boolean {
  return worklogs.some(
    (w) =>
      w.billable === true ||
      (w.valuationType === 'MANUAL' && (w.value ?? 0) > 0),
  );
}

export const SLA_PAUSE_STATUSES: TicketStatus[] = [
  TicketStatus.ON_HOLD,
  TicketStatus.PENDING_CUSTOMER,
  TicketStatus.PENDING_SANKHYA,
];

export function isSlaPauseResumeTransition(
  from: TicketStatus,
  to: TicketStatus,
): boolean {
  return SLA_PAUSE_STATUSES.includes(from) || SLA_PAUSE_STATUSES.includes(to);
}

export function assertDeskAllowsCancel(desk: {
  allowCancelTicket: boolean;
}): void {
  if (desk.allowCancelTicket === false) {
    throw new ForbiddenException('Esta mesa não permite cancelar tickets.');
  }
}

export function assertDeskAllowsAddSlaHours(desk: {
  allowAddSlaHours: boolean;
  slaControlEnabled: boolean;
}): void {
  if (desk.slaControlEnabled === false) {
    throw new BadRequestException(
      'O controle de SLA está desligado nesta mesa.',
    );
  }
  if (desk.allowAddSlaHours !== true) {
    throw new ForbiddenException(
      'Esta mesa não permite adicionar horas ao SLA.',
    );
  }
}

export function assertDeskAllowsPauseResume(
  desk: { allowPauseResumeSla: boolean },
  from: TicketStatus,
  to: TicketStatus,
): void {
  if (
    isSlaPauseResumeTransition(from, to) &&
    desk.allowPauseResumeSla === false
  ) {
    throw new ForbiddenException(
      'Esta mesa não permite pausar ou retomar o SLA.',
    );
  }
}

export function assertDeskAllowsReopen(
  desk: { allowReopenUnbilled: boolean; allowReopenBilled: boolean },
  billed: boolean,
): void {
  if (billed && desk.allowReopenBilled === false) {
    throw new ForbiddenException(
      'Esta mesa não permite reabrir tickets faturados.',
    );
  }
  if (!billed && desk.allowReopenUnbilled === false) {
    throw new ForbiddenException(
      'Esta mesa não permite reabrir tickets não faturados.',
    );
  }
}

export function assertListedAgentMayMutate(params: {
  desk: Pick<DeskOpenContext, 'listedGroupsOnly' | 'agents' | 'agentGroups'>;
  user: CurrentUserPayload;
  actor?: DeskActor;
}): void {
  const { desk, user } = params;
  const actor = params.actor ?? deskActorFromRole(user);
  // CARACTERIZACAO (#523): a trava so vale para escopo ASSIGNED; quem nao e atendente passa. Possivel defeito, preservado.
  if (actor.scope !== 'ASSIGNED') return;
  if (!desk.listedGroupsOnly) return;
  if (!isUserListedOnDesk(desk, user.id)) {
    throw new ForbiddenException(
      'Somente grupos ou agentes vinculados a esta mesa podem manipular o ticket.',
    );
  }
}

export function isClientRole(user: Pick<CurrentUserPayload, 'role'>): boolean {
  return user.role === Role.CLIENT || user.role === Role.CLIENT_MASTER;
}

/** Ator de mesas derivado do perfil: comportamento de hoje (flag desligada). */
export function deskActorFromRole(
  user: Pick<CurrentUserPayload, 'role'>,
): DeskActor {
  const scope: DeskScope =
    user.role === Role.ADMIN
      ? 'ALL'
      : user.role === Role.AGENT || user.role === Role.AGENT_MASTER
        ? 'ASSIGNED'
        : isClientRole(user)
          ? 'ORGANIZATION'
          : 'NONE';
  return { canUseInternalDesks: !isClientRole(user), scope };
}

/** Campos da mesa que isDeskUsableBy lê; o catálogo seleciona exatamente estes. */
export const DESK_CATALOG_SELECT = {
  active: true,
  acceptingNewTickets: true,
  internalUse: true,
  openByAgentsOnly: true,
  listedGroupsOnly: true,
  unlistedCanCreateTicket: true,
  allowCrossDeskInteraction: true,
  agents: { select: { id: true } },
  agentGroups: { select: { members: { select: { id: true } } } },
  organizations: { select: { id: true } },
} satisfies Prisma.ServiceDeskSelect;

export type DeskCatalogContext = Pick<
  ServiceDesk,
  | 'active'
  | 'acceptingNewTickets'
  | 'internalUse'
  | 'openByAgentsOnly'
  | 'listedGroupsOnly'
  | 'unlistedCanCreateTicket'
  | 'allowCrossDeskInteraction'
> &
  Pick<DeskOpenContext, 'agents' | 'agentGroups'> & {
    organizations?: { id: string }[];
  };

/** Mesa sem Cliente vinculado é global; senão precisa listar o Cliente. */
export function deskServesOrganization(
  desk: { organizations?: { id: string }[] },
  organizationId?: string | null,
): boolean {
  const organizations = desk.organizations ?? [];
  return (
    organizations.length === 0 ||
    organizations.some((org) => org.id === organizationId)
  );
}

/**
 * A mesa aparece para o usuário no catálogo de abertura: espelha as regras de
 * visibilidade de mesas (TenantHelper.getServiceDeskWhere) e de abertura
 * (assertDeskAllowsOpen), sem o que depende do chamado em si.
 */
export function isDeskUsableBy(
  desk: DeskCatalogContext,
  user: CurrentUserPayload,
  actor: DeskActor = deskActorFromRole(user),
): boolean {
  if (!desk.active || !desk.acceptingNewTickets) return false;
  if (actor.scope === 'ALL') return true;
  if (actor.scope === 'ORGANIZATION') {
    const internalOk =
      actor.canUseInternalDesks ||
      (!desk.internalUse && !desk.openByAgentsOnly);
    return internalOk && deskServesOrganization(desk, user.organizationId);
  }
  if (actor.scope === 'ASSIGNED') {
    const listed = isUserListedOnDesk(desk, user.id);
    if (!listed && !desk.allowCrossDeskInteraction) return false;
    return !(desk.listedGroupsOnly && !listed && !desk.unlistedCanCreateTicket);
  }
  return false;
}
