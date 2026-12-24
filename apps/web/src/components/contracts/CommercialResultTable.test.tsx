import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import {
  CommercialResultTable,
  type CommercialResult,
} from './CommercialReport';

const base: CommercialResult = {
  contractId: 'b',
  contractName: 'Beta',
  organizationId: 'o',
  organizationName: 'Empresa',
  type: 'MONTHLY_HOURS',
  period: '2026-11',
  effortMinutes: 80,
  bonusMinutes: 20,
  knownCostCents: 9000,
  unknownCostMinutes: 0,
  incrementalRevenueCents: 0,
  unknownRevenueMinutes: 0,
  fixedRevenueCents: 9000,
  totalRevenueCents: 9000,
  resultCents: 0,
  status: 'COMPLETE',
  estimatedMinutes: null,
  remainingEstimateMinutes: null,
  projectPriceCents: null,
  hasIncompleteCosts: false,
};
const rows = [
  base,
  {
    ...base,
    contractId: 'z',
    contractName: 'Zeta',
    resultCents: null,
    totalRevenueCents: null,
    effortMinutes: 600,
    knownCostCents: 0,
    hasIncompleteCosts: true,
    unknownCostMinutes: 600,
  },
  {
    ...base,
    contractId: 'a',
    contractName: 'Água',
    resultCents: -1000,
    totalRevenueCents: 2000,
    effortMinutes: 9,
    knownCostCents: 3000,
  },
  {
    ...base,
    contractId: 'd',
    contractName: 'Delta',
    resultCents: 10000,
    totalRevenueCents: 20000,
    effortMinutes: 120,
    knownCostCents: 10000,
  },
];

function names() {
  return within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.querySelector('td')!.textContent?.[0])
    .join('');
}

it('formata horas fracionadas com o padrão de Contratos e mantém ressalvas', () => {
  render(<CommercialResultTable rows={rows} />);
  expect(screen.getByText('1,33h')).toBeVisible();
  expect(screen.getAllByText(/Bonificação.*0,33h/)[0]).toBeVisible();
  expect(screen.getByText('Resultado desconhecido')).toBeVisible();
  expect(screen.getByText(/Custo incompleto: 600 min/)).toBeVisible();
});

it.each([
  ['Contrato / empresa', 'ÁBDZ', 'ZDBÁ'],
  ['Esforço / bonificação', 'ÁBDZ', 'ZDBÁ'],
  ['Receita gerencial', 'ÁBDZ', 'DBÁZ'],
  ['Custo conhecido', 'ZÁBD', 'DBÁZ'],
  ['Resultado operacional estimado', 'ÁBDZ', 'DBÁZ'],
])(
  'ordena %s nas duas direções e recupera a ordem recebida',
  async (label, asc, desc) => {
    const user = userEvent.setup();
    render(<CommercialResultTable rows={rows} />);
    const button = screen.getByRole('button', { name: label });
    await user.click(button);
    expect(names()).toBe(asc);
    expect(button.closest('th')).toHaveAttribute('aria-sort', 'ascending');
    await user.keyboard('{Enter}');
    expect(names()).toBe(desc);
    expect(button.closest('th')).toHaveAttribute('aria-sort', 'descending');
    await user.click(screen.getByRole('button', { name: 'Restaurar ordem' }));
    expect(names()).toBe('BZÁD');
    expect(button).toHaveFocus();
    expect(rows.map((r) => r.contractId)).toEqual(['b', 'z', 'a', 'd']);
  },
);

it('oferece PDF e Excel apenas para as linhas exibidas', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<CommercialResultTable rows={[]} />);
  expect(screen.queryByText('Exportar relatório')).toBeNull();
  rerender(<CommercialResultTable rows={rows} />);
  await user.click(screen.getByRole('button', { name: 'Exportar relatório' }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('PDF')).toBeTruthy();
  expect(dialog.getByText('Excel')).toBeTruthy();
  expect(dialog.getByText(/Linhas exibidas/)).toBeTruthy();
});
