import { expect, it } from 'vitest';
import {
  filtersToSearchParams,
  parseFiltersFromSearchParams,
} from './ticketFilterParams';
import {
  isTicketFilterColumn,
  serializeTicketColumnFilters,
  ticketFilterColumns,
} from './ticketColumnFilters';

it('permite somente as colunas publicadas', () => {
  for (const column of ticketFilterColumns)
    expect(isTicketFilterColumn(column)).toBe(true);
  for (const column of [
    'phone',
    'requesterPhone',
    'requesterExtension',
    'sla',
    '__proto__',
    'constructor',
  ])
    expect(isTicketFilterColumn(column)).toBe(false);
});
it('preserva valores exatos, inclusive vazio e caracteres reservados, no link compartilhado', () => {
  const filters = {
    columnFilters: { client: ['', '  P&D + São José '], agent: ['Ana', 'Bia'] },
    page: 2,
    limit: 10,
  };
  const params = filtersToSearchParams(filters);
  expect(params.get('columnFilters')).toBe(
    JSON.stringify(filters.columnFilters),
  );
  expect(
    parseFiltersFromSearchParams(new URLSearchParams(params.toString())),
  ).toEqual(filters);
});
it('aceita no máximo 100 valores por coluna e 4000 caracteres de JSON', () => {
  const hundred = Array.from({ length: 100 }, (_, index) => String(index));
  expect(serializeTicketColumnFilters({ number: hundred })).toBe(
    JSON.stringify({ number: hundred }),
  );
  expect(
    serializeTicketColumnFilters({ number: [...hundred, '100'] }),
  ).toBeUndefined();
  const value = 'a'.repeat(4000 - JSON.stringify({ title: [''] }).length);
  expect(serializeTicketColumnFilters({ title: [value] })).toHaveLength(4000);
  expect(
    serializeTicketColumnFilters({ title: [value + 'a'] }),
  ).toBeUndefined();
});
it.each([
  '{',
  '[]',
  '{}',
  'null',
  '{"title":"a"}',
  '{"agent":[]}',
  '{"client":["a",null]}',
  '{"client":["a"],"requesterPhone":["1"]}',
  JSON.stringify({ title: ['a'.repeat(4000)] }),
  JSON.stringify({ agent: Array(101).fill('a') }),
])(
  'descarta a seleção inválida inteira e preserva os demais filtros %#',
  (columnFilters) => {
    expect(
      parseFiltersFromSearchParams(
        new URLSearchParams({ columnFilters, search: 'wifi' }),
      ),
    ).toEqual({ search: 'wifi' });
  },
);
