import { Role } from '@prisma/client';
import { ReportsService } from './reports.service';

const startDate = '2026-01-01T03:00:00.000Z';
const endDate = '2026-02-01T03:00:00.000Z';
const filters = { view: 'customer' as const, startDate, endDate };
const admin = { id: 'admin', role: Role.ADMIN };
const organization = { id: 'a', name: 'Empresa', quarterlyBilling: true };
const state = {
  effectiveFrom: new Date(startDate),
  startsAt: new Date(startDate),
  endsAt: null,
  active: true,
  approved: true,
};
function monthly(id: string, monthlyFeeCents: number) {
  return {
    id,
    name: id,
    type: 'MONTHLY_HOURS',
    organizationId: 'a',
    organization,
    ...state,
    monthlyFeeCents,
    lifecycleEvents: [state],
    terms: [{ ...state, type: 'MONTHLY_HOURS', monthlyFeeCents }],
  };
}
const log = {
  ticket: { protocol: 'AP-1', requester: { organization } },
  startTime: new Date(startDate),
  minutes: 60,
  billable: true,
  valueCents: 30000,
  valuationType: 'MANUAL',
};
function setup(contracts: unknown[], logs: unknown[] = []) {
  const findMany = jest.fn().mockResolvedValue(contracts);
  const service = new ReportsService(
    {
      contract: { findMany },
      worklog: { findMany: jest.fn().mockResolvedValue(logs) },
    } as any,
    { canViewTicketValues: async () => true } as any,
    { isRbacPermissionOnly: () => false } as any,
  );
  return { service, findMany };
}
it('soma duas mensalidades, inclusive sem horas, excedente e avulso uma única vez', async () => {
  const { service } = setup(
    [monthly('A', 500000), monthly('B', 100000)],
    [
      {
        ...log,
        contractId: 'A',
        valuationType: 'CONTRACT',
        valueCents: 80000,
        valuationSnapshot: {
          segments: [
            {
              cycleStart: startDate,
              minutes: 60,
              coveredMinutes: 0,
              excessMinutes: 60,
              amountCents: 80000,
              costCents: 998877,
            },
          ],
        },
      },
      log,
      { ...log, valuationType: 'BONUS', valueCents: 0 },
      { ...log, billable: false, valueCents: 0 },
    ],
  );
  const result = await service.getBilling(admin, filters);
  expect(result).toMatchObject([
    {
      organizationId: 'a',
      monthlyFeeCents: 600000,
      totalValueCents: 710000,
      quarterlyBilling: true,
    },
  ]);
  expect(JSON.stringify(result)).not.toContain('998877');
});
it('apresenta três competências sem consumo com limite exclusivo', async () => {
  const { service } = setup([monthly('B', 100000)]);
  expect(
    await service.getBilling(admin, {
      ...filters,
      endDate: '2026-04-01T03:00:00Z',
    }),
  ).toMatchObject([{ totalValueCents: 300000, billableMinutes: 0 }]);
});
it('não mostra contratos de outra organização nem ao filtrar pelo ID', async () => {
  const { service, findMany } = setup([]);
  await service.getBilling(
    { id: 'm', role: Role.CLIENT_MASTER, organizationId: 'a' },
    { ...filters, contractId: 'b' },
  );
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ organizationId: 'a', id: 'b' }),
    }),
  );
});

it('mantém apenas consumo se faltar a permissão financeira de contratos', async () => {
  const findMany = jest.fn().mockResolvedValue([monthly('A', 100000)]);
  const service = new ReportsService(
    { contract: { findMany }, worklog: { findMany: async () => [log] } } as any,
    {
      canViewTicketValues: async () => true,
      getEffectivePermissions: async () =>
        new Set([
          'VIEW_ADMIN_REPORTS',
          'VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT',
        ]),
      hasPermission: async () => false,
    } as any,
    { isRbacPermissionOnly: () => true } as any,
  );
  const result = await service.getBilling(admin, filters);
  expect(findMany).not.toHaveBeenCalled();
  expect(result).toMatchObject([
    { totalValueCents: 30000, chargesHidden: true },
  ]);
});

it('preserva zero e marca mudança intramês e empreitada como pendentes', async () => {
  const changed = monthly('Parcial', 50000);
  changed.terms.push({
    ...changed.terms[0],
    effectiveFrom: new Date('2026-01-12'),
  });
  const project = monthly('Projeto', 50000);
  project.terms[0].type = 'FIXED_PROJECT';
  const { service } = setup(
    [monthly('Zero', 0), changed, project],
    [{ ...log, valueCents: null }],
  );
  const result = await service.getBilling(admin, filters);
  expect(result).toMatchObject([
    {
      totalValueCents: 0,
      unknownValuationCount: 1,
      entries: expect.arrayContaining([
        expect.objectContaining({ contract: 'Zero', amountCents: 0 }),
        expect.objectContaining({ contract: 'Parcial', amountCents: null }),
        expect.objectContaining({
          contract: 'Projeto',
          amountCents: null,
          period: 'A definir',
        }),
      ]),
    },
  ]);
});

it('não transforma o fim de uma modalidade mensal no meio do mês em mensalidade zero', async () => {
  const changed = monthly('Migrado', 50000);
  changed.terms.push({
    ...changed.terms[0],
    type: 'HOURLY',
    effectiveFrom: new Date('2026-01-12'),
  });
  const { service } = setup([changed]);
  expect(await service.getBilling(admin, filters)).toMatchObject([
    {
      totalValueCents: 0,
      entries: [{ contract: 'Migrado', amountCents: null }],
    },
  ]);
});
it('preserva mês encerrado e separa clientes homônimos mesmo após suspensão', async () => {
  const first = monthly('A', 50000);
  const second = { ...monthly('B', 10000), organizationId: 'b' };
  first.lifecycleEvents.push({
    ...state,
    active: false,
    effectiveFrom: new Date(endDate),
  });
  const { service } = setup([first, second]);
  expect(
    await service.getBilling(admin, {
      ...filters,
      endDate: '2026-03-01T03:00:00Z',
    }),
  ).toMatchObject([
    { organizationId: 'a', totalValueCents: 50000 },
    { organizationId: 'b', totalValueCents: 20000 },
  ]);
});
