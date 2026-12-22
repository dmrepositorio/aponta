export const ticketFilterColumns = [
  'number',
  'title',
  'client',
  'origin',
  'priority',
  'status',
  'stage',
  'serviceDesk',
  'resourceGroup',
  'agent',
  'requester',
  'requesterEmail',
] as const;
export type TicketFilterColumn = (typeof ticketFilterColumns)[number];
export type TicketColumnFilters = Partial<Record<TicketFilterColumn, string[]>>;

export function isTicketFilterColumn(id: string): id is TicketFilterColumn {
  return false;
}
export function serializeTicketColumnFilters(
  filters?: TicketColumnFilters,
): string | undefined {
  return undefined;
}
