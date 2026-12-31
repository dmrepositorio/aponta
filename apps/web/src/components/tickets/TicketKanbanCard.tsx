import { useMobileKanban } from './TicketKanbanNavigation';
import { useKanbanMove } from './TicketKanbanMove';
import { getAllowedStageIds } from './ticketKanbanStageRules';
import { ArrowRightLeft } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MoreVertical } from 'lucide-react';
import { TicketIndicators } from './TicketIndicators';
import type { Ticket } from '../../hooks/useTickets';
import { EzAvatar, EzDropdown, EzSlaChip } from '../ds';
import { useOpenInTab } from '../../contexts/TabsContext';
import {
  TicketPriorityGlyph,
  TicketPriorityTag,
  TicketStatusTag,
} from './TicketTags';

/** D6c "Exibir campos": optional card fields the Kanban's Configurações
 * popover can toggle. Título/Número are always shown (SPEC D6c/D7), so they
 * have no entry here. Omitted/undefined keeps the pre-existing behavior
 * (back-compat default: agent/client/sla visible, dates hidden) for callers
 * that don't wire a config — only `TicketKanban` passes real values. */
export interface TicketKanbanCardVisibleFields {
  agent?: boolean;
  client?: boolean;
  sla?: boolean;
  createdAt?: boolean;
  updatedAt?: boolean;
}

interface TicketKanbanCardProps {
  ticket: Ticket;
  /** D6 Configurações "Tag": Status (padrão) ou Prioridade. */
  tagField?: 'status' | 'priority';
  visibleFields?: TicketKanbanCardVisibleFields;
  /** Agrupamento efetivo do quadro; por `status` o cartão não repete a tag de status. */
  groupBy?: 'stage' | 'status' | 'agent' | 'priority';
}

function formatCardDate(value: string | null | undefined): string | null {
  if (!value) return null;
  return new Date(value).toLocaleDateString('pt-BR');
}

/** Prazo efetivo: o gravado mais as pausas acumuladas e a pausa em curso, como em `getSlaStatus` (apps/api). */
export function effectiveDeadline(
  deadline: string | null,
  ticket: Ticket,
  now: Date,
): string | null {
  if (!deadline) return null;
  const pausedMs = (ticket.slaAccumulatedPauseTime || 0) * 60000;
  const currentPauseMs = ticket.slaPausedAt
    ? Math.max(0, now.getTime() - new Date(ticket.slaPausedAt).getTime())
    : 0;
  return new Date(
    new Date(deadline).getTime() + pausedMs + currentPauseMs,
  ).toISOString();
}

/**
 * Card do Kanban redesenhado (SPEC DMTE-137 D7): sem apontamento/play inline
 * — o menu só abre o ticket (nesta aba interna ou, por nome, "em nova aba
 * interna"; o modelo de abas já evita duplicar, ver TabsContext).
 */
export function TicketKanbanCard({
  ticket,
  tagField = 'status',
  visibleFields,
  groupBy,
}: TicketKanbanCardProps) {
  const openInTab = useOpenInTab();
  const mobile = useMobileKanban();
  const movement = useKanbanMove();
  const canMove =
    movement &&
    (movement.byStage
      ? getAllowedStageIds(ticket, movement.stages).size > 0
      : ticket.status !== 'CLOSED');
  const now = new Date();
  const path = `/tickets/${ticket.id}`;
  const tabTitle = `#${ticket.protocol} - ${ticket.title}`;
  const showClient = visibleFields?.client !== false;
  const showAgent = visibleFields?.agent !== false;
  const showSla = visibleFields?.sla !== false;
  const showCreatedAt = visibleFields?.createdAt === true;
  const showUpdatedAt = visibleFields?.updatedAt === true;
  const hasSlaBadges =
    showSla &&
    !ticket.indicators &&
    Boolean(ticket.responseSlaStatus || ticket.resolveSlaStatus);
  // Agrupado por Status a coluna já diz o status: a tag some e o SLA sobe para a linha dela.
  const statusIsColumn = groupBy === 'status' && tagField !== 'priority';
  const slaChips = hasSlaBadges && <CardSla ticket={ticket} now={now} />;
  const clientName = showClient ? ticket.requester?.organization?.name : '';
  const createdAtLabel = showCreatedAt
    ? formatCardDate(ticket.createdAt)
    : null;
  const updatedAtLabel = showUpdatedAt
    ? formatCardDate(ticket.updatedAt)
    : null;

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    openInTab(path, tabTitle);
  };

  return (
    <li className="relative min-w-0 list-none rounded-[10px] border border-gray-200 bg-surface p-3 transition-colors hover:border-brand-500">
      <Link
        to={path}
        onClick={handleClick}
        aria-label={`#${ticket.protocol} - ${ticket.title}`}
        className="block rounded-[8px] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`flex min-w-0 items-center gap-2 ${canMove ? 'pr-16' : 'pr-6'}`}
          >
            <span className="font-mono text-[12px] font-medium text-gray-600 [overflow-wrap:anywhere]">
              #{ticket.protocol}
            </span>
            {tagField !== 'priority' && (
              <TicketPriorityGlyph priority={ticket.priority} />
            )}
          </span>
        </div>

        <p
          title={ticket.title}
          className="mt-1 line-clamp-2 [overflow-wrap:anywhere] text-[14px] leading-snug font-semibold text-gray-900"
        >
          {ticket.title}
        </p>

        <CardClient clientName={clientName} mobile={mobile}>
          {tagField === 'priority' ? (
            <TicketPriorityTag priority={ticket.priority} />
          ) : statusIsColumn ? (
            slaChips
          ) : (
            <TicketStatusTag status={ticket.status} />
          )}
        </CardClient>

        {showSla && ticket.indicators && (
          <div className="mt-2">
            <TicketIndicators ticket={ticket} kanban={!mobile} />
          </div>
        )}
        {(createdAtLabel || updatedAtLabel) && (
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-gray-400">
            {createdAtLabel && <span>Criado em {createdAtLabel}</span>}
            {updatedAtLabel && <span>Atualizado em {updatedAtLabel}</span>}
          </div>
        )}

        {((hasSlaBadges && !statusIsColumn) || (showAgent && ticket.agent)) && (
          <div
            data-testid="kanban-card-footer"
            className="mt-2 flex flex-wrap items-center justify-between gap-2"
          >
            {!statusIsColumn && slaChips}
            {showAgent && ticket.agent && (
              <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs text-gray-700">
                <EzAvatar
                  name={ticket.agent.name}
                  size={24}
                  className="shrink-0 ring-2 ring-surface"
                />
                <span className="truncate">{ticket.agent.name}</span>
              </span>
            )}
          </div>
        )}
        {showAgent && !ticket.agent && (
          <span className="mt-2 block text-xs text-gray-600">
            Sem responsável
          </span>
        )}
      </Link>
      <div className="absolute right-3 top-3 flex items-center gap-1">
        {movement && canMove && (
          <button
            type="button"
            aria-label={'Mover ' + ticket.protocol}
            title="Mover chamado"
            onClick={() => movement.open(ticket)}
            className="ez-focus -my-1.5 inline-flex size-8 items-center justify-center rounded-control text-gray-600 hover:bg-gray-100 hover:text-brand-700"
          >
            <ArrowRightLeft size={16} />
          </button>
        )}
        <EzDropdown
          align="right"
          trigger={<MoreVertical className="h-4 w-4 text-gray-400" />}
          aria-label="Mais ações"
          className="-my-1.5 -mr-1.5 h-8 w-8"
          options={[
            {
              label: 'Abrir chamado',
              onClick: () => openInTab(path, tabTitle),
            },
            {
              label: 'Abrir em nova aba interna',
              onClick: () => openInTab(path, tabTitle),
            },
          ]}
        />
      </div>
    </li>
  );
}

function CardSla({
  ticket,
  now,
}: {
  ticket: TicketKanbanCardProps['ticket'];
  now: Date;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <EzSlaChip
        kind="response"
        status={ticket.responseSlaStatus}
        deadline={effectiveDeadline(ticket.responseDeadline, ticket, now)}
        now={now}
      />
      <EzSlaChip
        kind="resolve"
        status={ticket.resolveSlaStatus}
        deadline={effectiveDeadline(ticket.resolveDeadline, ticket, now)}
        now={now}
      />
    </div>
  );
}

export default TicketKanbanCard;

function CardClient({
  mobile,
  clientName,
  children,
}: {
  mobile: boolean;
  clientName?: string | null;
  children: ReactNode;
}) {
  const label = mobile ? (clientName ?? '—') : clientName?.trim();
  if (!mobile && !label && !children) return null;
  return (
    <div
      className={`${mobile ? 'mt-2' : 'mt-1'} flex flex-wrap items-center justify-between gap-2`}
    >
      {(mobile || label) && (
        <span className="min-w-0 text-[13px] text-gray-600 [overflow-wrap:anywhere]">
          {label}
        </span>
      )}
      {children}
    </div>
  );
}
