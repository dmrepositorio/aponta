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

const maxJsonLength = 4000;

export function isTicketFilterColumn(id: string): id is TicketFilterColumn {
  return ticketFilterColumns.some((column) => column === id);
}

function isSelection(input: unknown): input is TicketColumnFilters {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const entries = Object.entries(input);
  return (
    entries.length > 0 &&
    entries.every(
      ([column, values]) =>
        isTicketFilterColumn(column) &&
        Array.isArray(values) &&
        values.length >= 1 &&
        values.length <= 100 &&
        // Uma string vazia seleciona os chamados sem valor nessa coluna.
        values.every((value) => typeof value === 'string'),
    )
  );
}

export function serializeTicketColumnFilters(
  filters?: TicketColumnFilters,
): string | undefined {
  if (!isSelection(filters)) return undefined;
  const json = JSON.stringify(filters);
  return json.length <= maxJsonLength ? json : undefined;
}

export function parseTicketColumnFilters(
  json: string | null,
): TicketColumnFilters | undefined {
  if (!json || json.length > maxJsonLength) return undefined;
  try {
    const parsed: unknown = JSON.parse(json);
    return isSelection(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}
