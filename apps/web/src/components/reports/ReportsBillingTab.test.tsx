import { useState, type ComponentProps } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { it, expect, vi } from 'vitest';
import { ReportsBillingTab } from './ReportsBillingTab';
import type { SortState } from './ReportsSortableTable';

type Props = ComponentProps<typeof ReportsBillingTab>;
const rows = ['Zulu', 'Alfa'].map((organizationName, i) => ({
  organizationName,
  organizationId: String(i),
  billableMinutes: 60,
  nonBillableMinutes: 30,
  coveredMinutes: 45,
  excessMinutes: 15,
  totalValueCents: i ? 0 : 12345,
  unknownValuationCount: i,
}));
function Panel({
  failed = false,
  invalid = false,
  restricted = false,
  empty = false,
}) {
  const [order, setOrder] = useState<SortState>(null);
  return (
    <ReportsBillingTab
      billingQ={
        {
          data: empty
            ? []
            : restricted
              ? rows.map((row) => ({ ...row, chargesHidden: true }))
              : rows,
          isError: failed,
        } as Props['billingQ']
      }
      contractsQ={{ data: [] }}
      contractId=""
      startMonth=""
      endMonth=""
      rangeInvalid={invalid}
      updateParams={vi.fn()}
      billingSort={order}
      setBillingSort={setOrder}
    />
  );
}

it('ordena pelo seletor e cabeçalho, inverte e restaura mantendo o total no fim', async () => {
  const user = userEvent.setup();
  render(<Panel />);
  const table = screen.getByRole('table');
  const first = () => within(table).getAllByRole('row')[1];
  const selector = screen.getByRole('combobox', { name: 'Ordenar por' });
  await user.click(selector);
  await user.click(screen.getByRole('option', { name: 'Valor conhecido' }));
  expect(first()).toHaveTextContent('Alfa');
  await user.click(
    screen.getByRole('button', { name: /inverter para decrescente/i }),
  );
  expect(first()).toHaveTextContent('Zulu');
  await user.click(
    within(table).getByRole('button', { name: 'Cliente / Organização' }),
  );
  expect(first()).toHaveTextContent('Alfa');
  await user.click(screen.getByRole('button', { name: 'Restaurar ordem' }));
  expect(first()).toHaveTextContent('Zulu');
  expect(table.querySelector('[aria-sort]')).toBeNull();
  expect(within(table).getAllByRole('row').at(-1)).toHaveTextContent(
    /Total.*123,45/,
  );
  expect(rows[0].organizationName).toBe('Zulu');
});
it('oculta resultados antigos e exportação em falha ou período inválido', () => {
  const { rerender } = render(<Panel failed />);
  expect(screen.queryByRole('table')).toBeNull();
  rerender(<Panel invalid />);
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByText('Exportar relatório')).toBeNull();
});

it('conserva os nomes dos cabeçalhos quando a aba estreita oculta os botões', () => {
  render(<Panel />);
  const headers = screen.getAllByRole('columnheader');
  expect(headers).toHaveLength(7);
  for (const header of headers) {
    const copy = header.cloneNode(true) as HTMLElement;
    const button = within(copy).getByRole('button');
    const label = button.textContent;
    button.remove();
    expect(copy.textContent).toBe(label);
  }
});

it('permite filtrar um cliente e conferir a composição sem incluir outros no total', async () => {
  const user = userEvent.setup();
  render(<Panel />);
  await user.click(screen.getByRole('combobox', { name: 'Cliente' }));
  await user.click(screen.getByRole('option', { name: 'Alfa' }));
  const table = screen.getByRole('table');
  expect(within(table).queryByText('Zulu')).toBeNull();
  expect(within(table).getAllByRole('row').at(-1)).toHaveTextContent(
    /Total.*0,00/,
  );
});

it('abre a composição do cliente e mostra pendências separadas da soma', async () => {
  const user = userEvent.setup();
  const item = {
    ...rows[0],
    monthlyFeeCents: 10000,
    totalValueCents: 12345,
    quarterlyBilling: true,
    entries: [
      {
        period: '2026-11',
        contract: 'Suporte',
        kind: 'Mensalidade',
        minutes: 0,
        source: '',
        amountCents: 10000,
      },
      {
        period: '2026-11',
        contract: 'Suporte',
        kind: 'Excedente',
        minutes: 60,
        source: 'AP-123',
        amountCents: 2345,
      },
      {
        period: 'A definir',
        contract: 'Projeto',
        kind: 'Empreitada sem competência',
        minutes: 0,
        source: '',
        amountCents: null,
      },
    ],
  };
  render(
    <ReportsBillingTab
      billingQ={{ data: [item], isError: false } as Props['billingQ']}
      contractsQ={{ data: [] }}
      contractId=""
      startMonth=""
      endMonth=""
      rangeInvalid={false}
      updateParams={vi.fn()}
      billingSort={null}
      setBillingSort={vi.fn()}
    />,
  );
  expect(screen.getByText('Cobrança trimestral')).toBeInTheDocument();
  await user.click(
    screen.getByRole('button', { name: 'Ver composição de Zulu' }),
  );
  const modal = screen.getByRole('dialog');
  expect(modal).toHaveTextContent(/Subtotal conhecido.*123,45/);
  expect(modal).toHaveTextContent(/AP-123/);
  expect(modal).toHaveTextContent('Pendente');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each([{ empty: true }, { invalid: true }])(
  'sem linhas, não promete mensalidades antes de conhecer as permissões',
  (props) => {
    render(<Panel {...props} />);
    expect(
      screen.queryByText(/Mensalidades e apontamentos por cliente/),
    ).toBeNull();
  },
);

it('mostra apenas consumo e o total parcial quando o perfil não recebe a composição', () => {
  render(<Panel restricted />);
  expect(screen.getByText(/Mensalidades não incluídas/)).toBeInTheDocument();
  expect(screen.getByText('Total conhecido (parcial)')).toBeInTheDocument();
  expect(screen.queryByText('Ver composição')).toBeNull();
});
