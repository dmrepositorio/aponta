import {
  parseTicketColumnFilters,
  serializeTicketColumnFilters,
} from './ticketColumnFilters';
import type { TicketFiltersInput } from '../hooks/useTickets';

export const ticketPageSizes = [10, 20, 50, 100];
// O deslocamento (página - 1) × limite precisa caber num inteiro de 32 bits.
function validPage(page: number, limit = 20) {
  return Number.isInteger(page) && page > 1 && (page - 1) * limit <= 2147483647;
}
const sortFields = new Set([
  'title',
  'protocol',
  'priority',
  'status',
  'agentId',
  'createdAt',
  'updatedAt',
  'responseDeadline',
  'resolveDeadline',
  'organizationName',
  'source',
  'stageName',
  'serviceDeskName',
  'resourceGroup',
  'agentName',
  'requesterName',
  'requesterEmail',
]);

/**
 * Reads a `TicketFiltersInput` from URL search params — shared by
 * `TicketsPage` (reads on load, e.g. a dashboard KPI link `?mine=true`) and
 * `TicketAdvancedSearchPage` ("Buscar" writes these same params before
 * navigating back to `/`, SPEC DMTE-137 D4). Kept as the single source of
 * truth so both stay in sync.
 */
export function parseFiltersFromSearchParams(
  params: URLSearchParams,
): TicketFiltersInput {
  const filters: TicketFiltersInput = {};
  const columnFilters = parseTicketColumnFilters(params.get('columnFilters'));
  if (columnFilters) filters.columnFilters = columnFilters;
  const serviceDeskId = params.get('serviceDeskId');
  if (serviceDeskId) filters.serviceDeskId = serviceDeskId;
  const organizationId = params.get('organizationId');
  if (organizationId) filters.organizationId = organizationId;
  const status = params.get('status');
  if (status) filters.status = status as TicketFiltersInput['status'];
  const priority = params.get('priority');
  if (priority) filters.priority = priority as TicketFiltersInput['priority'];
  const search = params.get('search');
  if (search) filters.search = search;
  const limit = ticketPageSizes.find(
    (size) => String(size) === params.get('limit'),
  );
  if (limit && limit !== 20) filters.limit = limit;
  const page = params.get('page');
  if (page && /^\d+$/.test(page) && validPage(Number(page), limit))
    filters.page = Number(page);
  if (params.get('mine') === 'true') filters.mine = true;
  if (params.get('unassigned') === 'true') filters.unassigned = true;
  if (params.get('paused') === 'true') filters.paused = true;
  if (params.get('overdue') === 'true') filters.overdue = true;
  if (params.get('notClosed') === 'true') filters.notClosed = true;
  if (params.get('closedOnly') === 'true') filters.closedOnly = true;
  const number = params.get('number');
  if (number) filters.number = number;
  const titleContains = params.get('titleContains');
  if (titleContains) filters.titleContains = titleContains;
  const requesterQuery = params.get('requesterQuery');
  if (requesterQuery) filters.requesterQuery = requesterQuery;
  const agentId = params.get('agentId');
  if (agentId) filters.agentId = agentId;
  const stageId = params.get('stageId');
  if (stageId) filters.stageId = stageId;
  const dateField = params.get('dateField');
  if (dateField)
    filters.dateField = dateField as TicketFiltersInput['dateField'];
  const dateFrom = params.get('dateFrom');
  if (dateFrom) filters.dateFrom = dateFrom;
  const dateTo = params.get('dateTo');
  if (dateTo) filters.dateTo = dateTo;
  const sortBy = params.get('sortBy');
  const sortDir = params.get('sortDir');
  if (sortBy && sortFields.has(sortBy)) {
    filters.sortBy = sortBy;
    filters.sortDir = sortDir === 'asc' ? 'asc' : 'desc';
  }
  return filters;
}

/** Inverse of `parseFiltersFromSearchParams` — keeps the URL bookmarkable/shareable. */
export function filtersToSearchParams(
  filters: TicketFiltersInput,
): URLSearchParams {
  const params = new URLSearchParams();
  const columnFilters = serializeTicketColumnFilters(filters.columnFilters);
  if (columnFilters) params.set('columnFilters', columnFilters);
  if (filters.serviceDeskId) params.set('serviceDeskId', filters.serviceDeskId);
  if (filters.organizationId)
    params.set('organizationId', filters.organizationId);
  if (filters.status) params.set('status', filters.status);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.search) params.set('search', filters.search);
  if (
    filters.limit &&
    filters.limit !== 20 &&
    ticketPageSizes.includes(filters.limit)
  )
    params.set('limit', String(filters.limit));
  if (filters.page && validPage(filters.page, filters.limit))
    params.set('page', String(filters.page));
  if (filters.mine) params.set('mine', 'true');
  if (filters.unassigned) params.set('unassigned', 'true');
  if (filters.paused) params.set('paused', 'true');
  if (filters.overdue) params.set('overdue', 'true');
  if (filters.notClosed) params.set('notClosed', 'true');
  if (filters.closedOnly) params.set('closedOnly', 'true');
  if (filters.number) params.set('number', filters.number);
  if (filters.titleContains) params.set('titleContains', filters.titleContains);
  if (filters.requesterQuery)
    params.set('requesterQuery', filters.requesterQuery);
  if (filters.agentId) params.set('agentId', filters.agentId);
  if (filters.stageId) params.set('stageId', filters.stageId);
  if (filters.dateField) params.set('dateField', filters.dateField);
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.sortBy && sortFields.has(filters.sortBy)) {
    params.set('sortBy', filters.sortBy);
    params.set('sortDir', filters.sortDir ?? 'desc');
  }
  return params;
}
