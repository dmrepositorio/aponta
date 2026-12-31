// Colunas, classes, campos e ids do quadro Kanban usados por mais de uma parte (issue 668).
import type { CSSProperties } from 'react';
import type { TicketStatus } from '../../hooks/useTickets';
import type { TicketKanbanCardVisibleFields } from './TicketKanbanCard';

export const statusColumns: TicketStatus[] = [
  'OPEN',
  'IN_PROGRESS',
  'ESCALATED',
  'PENDING_CUSTOMER',
  'PENDING_APPROVAL',
  'ON_HOLD',
  'PENDING_SANKHYA',
  'RESOLVED',
  'CLOSED',
];

/**
 * Responsive board (DMTE-458): the board scrolls horizontally with snap on
 * tablets (260px), shows one column on phones, and, from `lg`, columns share the
 * available width (flex-1, min 220px) so the board only scrolls when there are
 * more columns than fit. DMTE-527: o encaixe é `proximity` (não prende a
 * rolagem) e, a partir de `lg`, o `scroll-padding` à direita reserva o espaço
 * das faixas recolhidas, que ficam fixas na borda (ver `CollapsedColumn`).
 */
export const KANBAN_BOARD_CLASS =
  'kanban-scroll flex items-start gap-3 overflow-x-auto pb-4 snap-x snap-proximity lg:gap-4 lg:scroll-pr-[var(--strips-width)]';

/** Colunas que abrem recolhidas quando o usuário ainda não escolheu (DMTE-527 AC-07). */
export const FINAL_STATUSES: TicketStatus[] = ['RESOLVED', 'CLOSED'];

/** Faixa recolhida (48 px) mais o `gap-4` do quadro: cada faixa fixa fica uma posição à esquerda da seguinte, onde estaria no fim do quadro. */
export const STRIP_STEP_PX = 64;
export const stripRight = (collapsedIds: string[], id: string) =>
  (collapsedIds.length - 1 - collapsedIds.indexOf(id)) * STRIP_STEP_PX;
/** Alvo de 32 px (WCAG 2.5.8) com margem negativa (vertical e à esquerda) para o cabeçalho da coluna manter a altura e o ícone no mesmo lugar. */
export const collapseButtonClass =
  '-my-1.5 -ml-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-gray-400 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';
export const boardStyle = (collapsedIds: string[]) =>
  ({
    '--strips-width': `${collapsedIds.length * STRIP_STEP_PX}px`,
  }) as CSSProperties;
export const KANBAN_COLUMN_CLASS =
  'flex w-[80vw] max-w-[320px] shrink-0 snap-start sm:w-[260px] lg:w-auto lg:min-w-[220px] lg:max-w-none lg:flex-1 lg:data-[density=regular]:max-w-[420px] lg:data-[density=compact]:min-w-48 lg:data-[density=compact]:max-w-48 lg:data-[density=compact]:px-3 max-[721px]:!w-full max-[721px]:!max-w-none max-[721px]:!p-0 max-[721px]:!border-0 max-[721px]:!bg-transparent [&_h3]:min-w-0 [&_h3]:[overflow-wrap:anywhere]';

/** "Ordenar" fields (D6b) — only fields that exist in the Aponta ticket model. */
export const SORT_FIELDS: { id: string; label: string }[] = [
  { id: 'title', label: 'Título' },
  { id: 'protocol', label: 'Número' },
  { id: 'agent', label: 'Responsável' },
  { id: 'priority', label: 'Prioridade' },
  { id: 'resolveDeadline', label: 'Vencimento de solução' },
  { id: 'responseDeadline', label: 'Vencimento de atendimento' },
  { id: 'createdAt', label: 'Data de criação' },
  { id: 'status', label: 'Status' },
  { id: 'updatedAt', label: 'Data de atualização' },
];

/**
 * D6c "Exibir campos": card fields the Configurações popover can toggle.
 * Título/Número are fixed (D6c/D7) and have no entry here. Defaults show Responsável,
 * Cumprimento SLA and Cliente unless the user has disabled them.
 * "Tempo no estágio" from the benchmark is NOT included — it would need a
 * new per-ticket aggregation over `TicketAudit` STAGE_CHANGED entries (no
 * such field exists on Ticket today), which is a backend decision beyond
 * this correction round's scope.
 */
export const KANBAN_FIELDS: {
  id: keyof TicketKanbanCardVisibleFields;
  label: string;
  defaultVisible: boolean;
}[] = [
  { id: 'agent', label: 'Responsável', defaultVisible: true },
  { id: 'client', label: 'Cliente', defaultVisible: true },
  { id: 'sla', label: 'Cumprimento SLA', defaultVisible: true },
  { id: 'createdAt', label: 'Data de criação', defaultVisible: false },
  {
    id: 'updatedAt',
    label: 'Data de última atualização',
    defaultVisible: false,
  },
];

export const DEFAULT_KANBAN_FIELD_VISIBILITY = KANBAN_FIELDS.reduce<
  Record<string, boolean>
>((acc, field) => {
  acc[field.id] = field.defaultVisible;
  return acc;
}, {});

/**
 * Synthetic column id for tickets with no recognized current stage on the
 * selected mesa — either `ticket.stageId` is null, or it points at a stage
 * that doesn't belong to this mesa's current stage list (e.g. deleted
 * stage). Not a real `TicketStage.id`. The backend has no "unset stage"
 * operation, so this column never accepts a drop — but its cards ARE
 * draggable OUT to the mesa's initial stage(s), since the backend allows
 * that exact move for a stageless ticket (see `getAllowedStageIds`).
 */
export const NO_STAGE_COLUMN_ID = '__NO_STAGE__';
export const RESTRICTED_STAGE_MESSAGE =
  'Transição de estágio não permitida para este chamado.';

export interface ServiceDesk {
  id: string;
  name: string;
}
