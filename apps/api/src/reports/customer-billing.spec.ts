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
