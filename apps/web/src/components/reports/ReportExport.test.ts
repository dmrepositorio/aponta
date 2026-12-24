import { expect, it } from 'vitest';
import { commercialReport, billingReport } from './financialReports';

const client = {
  organizationId: 'private-id',
  organizationName: '=1+2',
  billableMinutes: 90,
  nonBillableMinutes: 30,
  coveredMinutes: 60,
  excessMinutes: 30,
  totalValueCents: 12345,
  unknownValuationCount: 1,
};

it('preserva o fim exclusivo e soma minutos e centavos antes de converter', () => {
  const report = billingReport(
    [client, { ...client, organizationName: 'Água', totalValueCents: 5 }],
    'Mensal',
    '2026-10',
    '2026-12',
  );
  expect(report.context).toContain('Até 2026-12 (exclusivo)');
  expect(report.rows[0]).toEqual(['=1+2', 1.5, 0.5, 2, 1, 0.5, 123.45, 1]);
  expect(report.totals).toEqual(['Total', 3, 1, 4, 2, 1, 123.5, 2]);
  expect(JSON.stringify(report)).not.toContain(client.organizationId);
});

it('mantém a ordem, a apuração parcial e o zero sem divulgar dados internos', () => {
  const row = {
    contractId: 'id',
    contractName: 'Zulu',
    organizationId: 'org',
    organizationName: 'Empresa',
    type: 'FIXED_PROJECT',
    period: '2026-11',
    effortMinutes: 90,
    bonusMinutes: 30,
    knownCostCents: 0,
    unknownCostMinutes: 90,
    incrementalRevenueCents: 0,
    unknownRevenueMinutes: 30,
    fixedRevenueCents: null,
    totalRevenueCents: null,
    resultCents: null,
    status: 'PROJECT_MONTH_REVENUE_UNALLOCATED',
    estimatedMinutes: null,
    remainingEstimateMinutes: null,
    projectPriceCents: 12345678,
    hasIncompleteCosts: true,
  };
  const report = commercialReport(
    [row, { ...row, contractName: 'Alfa', resultCents: 0 }],
    '2026-11',
    false,
  );
  expect(report.rows.map((r) => r[0])).toEqual(['Zulu', 'Alfa']);
  expect(report.rows[0][10]).toBe('Resultado desconhecido');
  expect(report.rows[1][10]).toBe(0);
  for (const note of [
    'Receita incompleta: 30 min',
    'Custo incompleto: 90 min',
    'sem rateio mensal',
    'Saldo parcial',
  ])
    expect(report.rows[0][11]).toContain(note);
  expect(JSON.stringify(report)).not.toContain('12345678');
});

it('separa a composição do resumo e identifica valores que ainda não podem ser somados', () => {
  const entry = {
    period: '2026-11',
    contract: 'Suporte',
    source: '',
    kind: 'Mensalidade',
    minutes: 0,
    amountCents: 10000,
  };
  const report = billingReport(
    [
      {
        ...client,
        monthlyFeeCents: 10000,
        totalValueCents: 10000,
        quarterlyBilling: true,
        entries: [
          entry,
          { ...entry, amountCents: null, kind: 'Mês parcial ou alteração' },
        ],
      },
    ],
    'Todos',
    '',
    '',
  );
  expect(report.totals?.[0]).toContain('parcial');
  expect(report.details?.rows[0]).toEqual([
    '=1+2',
    '2026-11',
    'Suporte',
    '—',
    'Mensalidade',
    '—',
    100,
    'Trimestral',
  ]);
  expect(report.details?.rows[1][6]).toBe('Pendente');
});

it('sinaliza total parcial para quem só vê consumo e tem valor pendente', () => {
  const report = billingReport(
    [{ ...client, chargesHidden: true }],
    'Contratos e avulsos',
    '',
    '',
  );
  expect(report.totals?.[0]).toBe('Total conhecido (parcial)');
  expect(report.details).toBeUndefined();
  expect(report.note).toContain('Mensalidades não incluídas');
});
