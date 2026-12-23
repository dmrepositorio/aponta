import { describe, expect, it } from 'vitest';
import {
  filtersToSearchParams,
  parseFiltersFromSearchParams,
} from './ticketFilterParams';

describe('parseFiltersFromSearchParams (D4/D8)', () => {
  it('parses every Busca avançada field from the URL', () => {
    const params = new URLSearchParams({
      number: '0001',
      titleContains: 'impressora',
      requesterQuery: 'maria',
      agentId: 'agent-1',
      stageId: 'stage-1',
      dateField: 'closedAt',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
    });

    expect(parseFiltersFromSearchParams(params)).toEqual({
      number: '0001',
      titleContains: 'impressora',
      requesterQuery: 'maria',
      agentId: 'agent-1',
      stageId: 'stage-1',
      dateField: 'closedAt',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
    });
  });

  it('round-trips through filtersToSearchParams and back', () => {
    const original = {
      serviceDeskId: 'sd-1',
      organizationId: 'org-1',
      status: 'OPEN' as const,
      priority: 'HIGH' as const,
      search: 'vpn',
      number: '0042',
      titleContains: 'vpn',
      requesterQuery: 'joão',
      agentId: 'agent-7',
      stageId: 'stage-2',
      dateField: 'createdAt' as const,
      dateFrom: '2026-02-01',
      dateTo: '2026-02-28',
      mine: true,
      unassigned: true,
      paused: true,
      overdue: true,
      notClosed: true,
      closedOnly: true,
    };

    const roundTripped = parseFiltersFromSearchParams(
      filtersToSearchParams(original),
    );

    expect(roundTripped).toEqual(original);
  });
});

it.each(['asc', 'desc'] as const)(
  'preserva ordenação %s e filtros na URL',
  (sortDir) => {
    const filters = {
      sortBy: 'organizationName',
      sortDir,
      page: 3,
      search: 'rede',
    };
    expect(
      parseFiltersFromSearchParams(filtersToSearchParams(filters)),
    ).toEqual(filters);
  },
);
it.each(['requesterPhone', 'requesterExtension', 'sla', 'invalido'])(
  'ignora ordenação por %s',
  (sortBy) => {
    expect(
      parseFiltersFromSearchParams(
        new URLSearchParams({ sortBy, sortDir: 'asc' }),
      ),
    ).toEqual({});
  },
);

it.each(['2.5', '-1', 'Infinity', '9007199254740991', '1e7'])(
  'ignora página inválida %s e limite sem suporte',
  (page) => {
    expect(
      parseFiltersFromSearchParams(new URLSearchParams({ page, limit: '110' })),
    ).toEqual({});
  },
);
it('mantém o limite ao compartilhar a página', () => {
  const filters = { page: 3, limit: 50 };
  expect(parseFiltersFromSearchParams(filtersToSearchParams(filters))).toEqual(
    filters,
  );
});
