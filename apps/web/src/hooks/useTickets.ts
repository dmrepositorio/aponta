import type { EffortSummary } from '../components/tickets/TicketEffort';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  serializeTicketColumnFilters,
  type TicketFilterColumn,
  type TicketColumnFilters,
} from '../lib/ticketColumnFilters';
import { api } from '../lib/api';

export type TicketStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED'
  | 'PENDING_CUSTOMER'
  | 'ON_HOLD'
  | 'PENDING_APPROVAL'
  | 'PENDING_SANKHYA'
  | 'ESCALATED';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type TicketSource = 'WEB' | 'EMAIL' | 'WHATSAPP';

export type SlaStatus = 'ON_TRACK' | 'AT_RISK' | 'BREACHED';

export interface Ticket {
  indicators?: {
    effectiveResolveDeadline: string | null;
    internal?: {
      asOf: string;
      nextStep?: string;
      schedule?: 'CURRENT' | 'UPCOMING' | 'ENDED' | 'NONE' | null;
      effort?: EffortSummary | null;
      deadlineChange?: {
        origin: 'MANAGER' | 'TECHNICAL';
        previousDeadline: string | null;
      };
      effectiveResponseDeadline: string | null;
      slaPercent: number | null;
      remainingMinutes: number | null;
    };
  };
  commercialOrganization?: { acronym: string | null; name: string } | null;
  id: string;
  protocol: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  source?: TicketSource;
  requesterId: string;
  requester?: {
    id: string;
    name: string;
    email: string;
    /** Only returned to staff roles (DMTE-502); the API omits them for CLIENT/CLIENT_MASTER. */
    phone?: string | null;
    extension?: string | null;
    organizationId: string | null;
    organization?: { id: string; name: string } | null;
  };
  agentId: string | null;
  agent?: { id: string; name: string } | null;
  serviceDeskId: string;
  resourceGroup?: string | null;
  responseDeadline: string | null;
  resolveDeadline: string | null;
  closedAt?: string | null;
  slaPausedAt?: string | null;
  slaAccumulatedPauseTime?: number;
  responseSlaStatus?: SlaStatus | null;
  resolveSlaStatus?: SlaStatus | null;
  csatScore?: number | null;
  csatComment?: string | null;
  parentTicketId?: string | null;
  parentTicket?: {
    id: string;
    protocol: string;
    title: string;
    status: TicketStatus;
  } | null;
  subTickets?: {
    id: string;
    protocol: string;
    title: string;
    status: TicketStatus;
  }[];
  serviceDesk?: {
    id?: string;
    name?: string;
    displayName?: string | null;
    evaluationEnabled?: boolean;
    ticketSections?: { key: string; enabled: boolean; sortOrder: number }[];
  };
  stageId?: string | null;
  stage?: {
    id: string;
    name: string;
    isInitial: boolean;
    isFinal: boolean;
  } | null;
  /** Stages reachable from the ticket's current stage (desk-configured `TicketStageTransition`), for "Próximo Estágio". */
  nextStages?: {
    id: string;
    name: string;
    isFinal: boolean;
    position: number;
  }[];
  /**
   * Statuses the API accepts as the next one for this reader (GET /tickets/:id only; absent for
   * CLIENT and from older API versions). The server validates; the UI only reflects.
   */
  allowedStatuses?: TicketStatus[];
  createdAt: string;
  updatedAt: string;
}

export interface TicketsMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface TicketsPage {
  data: Ticket[];
  meta: TicketsMeta;
}

export interface TicketFiltersInput {
  columnFilters?: TicketColumnFilters;
  serviceDeskId?: string;
  organizationId?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  search?: string;
  page?: number;
  limit?: number;
  /** "Meus" KPI: tickets assigned to the current user. */
  mine?: boolean;
  /** "Não atendidos" KPI: open tickets with no agent assigned. */
  unassigned?: boolean;
  /** "Pausados" KPI: ON_HOLD / PENDING_CUSTOMER / PENDING_SANKHYA (status que pausam o SLA). */
  paused?: boolean;
  /** "Vencidos" KPI: SLA response or resolve deadline breached. */
  overdue?: boolean;
  /** Only tickets not yet RESOLVED/CLOSED — used by the Agenda ticket picker and Busca avançada "Abertos" shortcut. */
  notClosed?: boolean;
  /** Busca avançada "Fechados" shortcut (D4): only RESOLVED/CLOSED tickets. */
  closedOnly?: boolean;
  /** Busca avançada "Número" — substring do protocolo. */
  number?: string;
  /** Busca avançada "Título" — substring do título. */
  titleContains?: string;
  /** Busca avançada "Solicitante" — substring de nome/e-mail. */
  requesterQuery?: string;
  /** Busca avançada "Atendente". */
  agentId?: string;
  /** Kanban: filtro de avatares (multi-seleção). */
  agentIds?: string[];
  /** Busca avançada "Estágio" (desabilitado até escolher a Mesa). */
  stageId?: string;
  /** Busca avançada "Data": abertura (createdAt, padrão) ou fechamento. */
  dateField?: 'createdAt' | 'closedAt';
  dateFrom?: string;
  dateTo?: string;
  /** Kanban "Ordenar" / Busca avançada — campo e direção de ordenação. */
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

function ticketQueryParams(filters: TicketFiltersInput) {
  const params: Record<string, string | string[] | number> = {
    page: filters.page ?? 1,
    limit: filters.limit ?? 20,
  };
  const columnFilters = serializeTicketColumnFilters(filters.columnFilters);
  if (columnFilters) params.columnFilters = columnFilters;
  if (filters.agentIds?.length) params.agentIds = filters.agentIds;

  for (const key of [
    'serviceDeskId',
    'organizationId',
    'status',
    'priority',
    'search',
    'number',
    'titleContains',
    'requesterQuery',
    'agentId',
    'stageId',
    'dateField',
    'dateFrom',
    'dateTo',
    'sortBy',
    'sortDir',
  ] as const) {
    const value = filters[key];
    if (value) params[key] = value;
  }
  for (const key of [
    'mine',
    'unassigned',
    'paused',
    'overdue',
    'notClosed',
    'closedOnly',
  ] as const) {
    if (filters[key]) params[key] = 'true';
  }
  return params;
}

/**
 * Fetches the visible ticket queue via `GET /tickets` (Task 5, extended in
 * Issue #08 with search + pagination). Filters are optional and map
 * directly to the endpoint's query params; the server already scopes
 * results by role (CLIENTs only see their own tickets), so no client-side
 * filtering is applied. The filter values are part of the query key
 * (omitted when inactive so `undefined` and "no filter" hash the same),
 * which makes Tanstack Query cache and refetch per filter+page combination.
 */
export function useTickets(
  filters: TicketFiltersInput = {},
  includeIndicators = false,
) {
  const params = ticketQueryParams(filters);
  if (includeIndicators) params.includeIndicators = 'true';
  return useQuery({
    queryKey: ['tickets', params],
    // Um relógio para a página, sem temporizador ou requisição por cartão.
    refetchInterval: includeIndicators ? 60000 : false,
    queryFn: async () => {
      const response = await api.get<TicketsPage>('/tickets', { params });
      return response.data;
    },
    // Ao refiltrar ou trocar de página a tela segue mostrando o resultado anterior (marcado como
    // ocupado) até o novo chegar, em vez de trocar a tabela por um spinner.
    placeholderData: keepPreviousData,
    // Defensive: normalize so `.data` is always an array for every consumer,
    // even if the backend/proxy ever returns an unexpected payload shape.
    select: (page) => ({
      ...page,
      data: Array.isArray(page?.data) ? page.data : [],
    }),
  });
}

export async function fetchTicketColumnValues(
  filters: TicketFiltersInput,
  column: TicketFilterColumn,
): Promise<{ value: string; count: number }[]> {
  const response = await api.get<{ value: string; count: number }[]>(
    '/tickets/column-values',
    {
      params: { ...ticketQueryParams(filters), column },
    },
  );
  return response.data;
}

export default useTickets;
