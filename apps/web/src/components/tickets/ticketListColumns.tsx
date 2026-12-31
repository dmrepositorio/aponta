// Colunas da lista de chamados e opções de "Agrupar por". São dados: a lista decide quais aparecem
// (perfil e preferência da tela) (issue 649, divisão da TicketList sem mudar comportamento).
import type { ReactNode } from 'react';
import type { Ticket } from '../../hooks/useTickets';
import { priorityLabels, statusLabels } from './TicketCard';
import { TicketPriorityTag, TicketStatusTag } from './TicketTags';
import {
  renderDateTime,
  TicketNumberLink,
  TicketSlaCell,
} from './TicketListCells';

export const sourceLabels: Record<string, string> = {
  WEB: 'Web',
  EMAIL: 'E-mail',
  WHATSAPP: 'WhatsApp',
};

export interface ColumnDef {
  id: string;
  label: string;
  /** Whitelisted backend `sortBy` field (D8) — omit for columns with no server-side sort support. */
  sortField?: string;
  render: (ticket: Ticket) => ReactNode;
  defaultVisible: boolean;
  /** The API only sends this data to staff (ADMIN/AGENT_MASTER/AGENT), so any other role never gets the column. */
  staffOnly?: boolean;
}

export const COLUMNS: ColumnDef[] = [
  {
    id: 'number',
    label: 'Número',
    sortField: 'protocol',
    defaultVisible: true,
    render: (t) => <TicketNumberLink ticket={t} />,
  },
  {
    id: 'title',
    label: 'Título',
    sortField: 'title',
    defaultVisible: true,
    render: (t) => (
      <span className="block min-w-[13rem] [overflow-wrap:anywhere] text-[14px] font-semibold leading-snug text-gray-900">
        {t.title}
      </span>
    ),
  },
  {
    id: 'client',
    label: 'Cliente',
    sortField: 'organizationName',
    defaultVisible: true,
    render: (t) => <span>{t.requester?.organization?.name ?? '—'}</span>,
  },
  {
    id: 'origin',
    label: 'Origem',
    sortField: 'source',
    defaultVisible: true,
    render: (t) => <span>{sourceLabels[t.source ?? 'WEB'] ?? '—'}</span>,
  },
  {
    id: 'priority',
    label: 'Prioridade',
    sortField: 'priority',
    defaultVisible: true,
    render: (t) => <TicketPriorityTag priority={t.priority} />,
  },
  {
    id: 'status',
    label: 'Status',
    sortField: 'status',
    defaultVisible: true,
    render: (t) => <TicketStatusTag status={t.status} />,
  },
  {
    id: 'stage',
    label: 'Estágio',
    sortField: 'stageName',
    defaultVisible: true,
    render: (t) => <span>{t.stage?.name ?? '—'}</span>,
  },
  {
    id: 'sla',
    label: 'SLA',
    defaultVisible: true,
    render: (t) => <TicketSlaCell ticket={t} />,
  },
  {
    id: 'serviceDesk',
    label: 'Mesa de serviço',
    sortField: 'serviceDeskName',
    defaultVisible: false,
    render: (t) => (
      <span>{t.serviceDesk?.displayName ?? t.serviceDesk?.name ?? '—'}</span>
    ),
  },
  {
    id: 'resourceGroup',
    label: 'Grupo de recursos',
    sortField: 'resourceGroup',
    defaultVisible: false,
    render: (t) => <span>{t.resourceGroup || '—'}</span>,
  },
  {
    id: 'agent',
    label: 'Responsável',
    sortField: 'agentName',
    defaultVisible: false,
    render: (t) => <span>{t.agent?.name ?? 'Não atribuído'}</span>,
  },
  {
    id: 'requester',
    label: 'Solicitante',
    sortField: 'requesterName',
    defaultVisible: false,
    render: (t) => <span>{t.requester?.name ?? '—'}</span>,
  },
  {
    id: 'requesterEmail',
    label: 'E-mail do solicitante',
    sortField: 'requesterEmail',
    defaultVisible: false,
    render: (t) => <span>{t.requester?.email || '—'}</span>,
  },
  {
    id: 'requesterPhone',
    label: 'Telefone do solicitante',
    defaultVisible: false,
    staffOnly: true,
    render: (t) => <span>{t.requester?.phone || '—'}</span>,
  },
  {
    id: 'requesterExtension',
    label: 'Ramal do solicitante',
    defaultVisible: false,
    staffOnly: true,
    render: (t) => <span>{t.requester?.extension || '—'}</span>,
  },
  {
    id: 'createdAt',
    label: 'Criado em',
    sortField: 'createdAt',
    defaultVisible: false,
    render: (t) => renderDateTime(t.createdAt),
  },
  {
    id: 'updatedAt',
    label: 'Atualizado em',
    sortField: 'updatedAt',
    defaultVisible: false,
    render: (t) => renderDateTime(t.updatedAt),
  },
  {
    id: 'responseDeadline',
    label: 'Prazo de resposta',
    sortField: 'responseDeadline',
    defaultVisible: false,
    render: (t) =>
      renderDateTime(
        t.indicators?.internal
          ? t.indicators.internal.effectiveResponseDeadline
          : t.responseDeadline,
      ),
  },
  {
    id: 'resolveDeadline',
    label: 'Prazo de solução',
    sortField: 'resolveDeadline',
    defaultVisible: false,
    render: (t) =>
      renderDateTime(
        t.indicators
          ? t.indicators.effectiveResolveDeadline
          : t.resolveDeadline,
      ),
  },
];

export const DEFAULT_COLUMN_VISIBILITY = COLUMNS.reduce<
  Record<string, boolean>
>((acc, col) => {
  acc[col.id] = col.defaultVisible;
  return acc;
}, {});

interface GroupOption {
  id: string;
  label: string;
  keyOf: (ticket: Ticket) => string;
}

export const GROUP_OPTIONS: GroupOption[] = [
  { id: 'none', label: 'Nenhum', keyOf: () => '' },
  {
    id: 'organization',
    label: 'Cliente',
    keyOf: (t) => t.requester?.organization?.name ?? 'Sem cliente',
  },
  {
    id: 'stage',
    label: 'Estágio',
    keyOf: (t) => t.stage?.name ?? 'Sem estágio',
  },
  { id: 'status', label: 'Status', keyOf: (t) => statusLabels[t.status] },
  {
    id: 'priority',
    label: 'Prioridade',
    keyOf: (t) => priorityLabels[t.priority],
  },
  {
    id: 'agent',
    label: 'Responsável',
    keyOf: (t) => t.agent?.name ?? 'Não atribuído',
  },
  {
    id: 'serviceDesk',
    label: 'Mesa de serviço',
    keyOf: (t) =>
      t.serviceDesk?.displayName ?? t.serviceDesk?.name ?? 'Sem mesa',
  },
  {
    id: 'requester',
    label: 'Solicitante',
    keyOf: (t) => t.requester?.name ?? 'Sem solicitante',
  },
];
