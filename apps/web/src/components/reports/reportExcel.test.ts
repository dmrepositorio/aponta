import writeExcel from 'write-excel-file/browser';
vi.mock('write-excel-file/browser', { spy: true });
import { expect, it, vi } from 'vitest';
import { generate } from './reportExcel';
import { billingReport } from './financialReports';

it('gera planilha grande sem criar worker de URL blob bloqueado em produção', async () => {
  const rows = Array.from({ length: 1000 }, (_, i) => ({
    organizationId: String(i),
    organizationName: 'Cliente ' + i,
    billableMinutes: 90,
    nonBillableMinutes: 30,
    coveredMinutes: 60,
    excessMinutes: 30,
    totalValueCents: 15000,
    unknownValuationCount: 0,
  }));
  const file = await generate(
    billingReport(rows, 'Todos os contratos', '', ''),
  );
  // O Node usa worker_threads. Somente o navegador impõe a CSP do nginx.
  expect(vi.mocked(writeExcel).mock.calls[0]?.slice(2)).toEqual([
    expect.objectContaining({ worker: false }),
  ]);
  expect(file.size).toBeGreaterThan(1000);
});
