import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { EzEntityGridPagination } from './EzEntityGridPagination';

const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];
function Pagination({ label }: { label: string }) {
  const table = useReactTable({
    data: rows,
    columns: [{ accessorKey: 'id' }],
    initialState: { pagination: { pageIndex: 0, pageSize: 2 } },
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  return (
    <EzEntityGridPagination
      table={table}
      tableLabel={label}
      resolvedPageSizeOptions={[2, 5]}
      handlePageSizeChange={(event) =>
        table.setPageSize(Number(event.target.value))
      }
    />
  );
}

it('distingue grades e leva o foco do rótulo ao seletor visível da própria grade', async () => {
  const user = userEvent.setup();
  render(
    <>
      <Pagination label="Chamados" />
      <Pagination label="Clientes" />
    </>,
  );
  const labels = screen.getAllByText(
    'Linhas por página:',
  ) as HTMLLabelElement[];
  expect(labels[0].htmlFor).not.toBe(labels[1].htmlFor);
  const clients = within(
    screen.getByRole('navigation', { name: 'Paginação de Clientes' }),
  );
  await user.click(labels[1]);
  expect(
    clients.getByRole('combobox', { name: 'Linhas por página:' }),
  ).toHaveFocus();
  await user.keyboard('{ArrowDown}{End}{Enter}');
  expect(clients.getByRole('status')).toHaveTextContent('1-3 de 3');
  expect(
    within(
      screen.getByRole('navigation', { name: 'Paginação de Chamados' }),
    ).getByRole('status'),
  ).toHaveTextContent('1-2 de 3');
});

it('anuncia faixa e página juntas e mantém o foco na ação disponível nos limites', async () => {
  const user = userEvent.setup();
  render(<Pagination label="Chamados" />);
  const status = screen.getByRole('status');
  expect(status).toHaveAttribute('aria-atomic', 'true');
  expect(status).toHaveTextContent('Página 1 de 2');
  const previous = screen.getByRole('button', { name: 'Página anterior' });
  const next = screen.getByRole('button', { name: 'Próxima página' });
  expect(previous).toBeDisabled();
  next.focus();
  await user.keyboard('{Enter}');
  expect(status).toHaveTextContent('3-3 de 3');
  expect(status).toHaveTextContent('Página 2 de 2');
  expect(next).toBeDisabled();
  expect(previous).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(next).toHaveFocus();
  expect(status).toHaveTextContent('1-2 de 3');
});

it('mantém os dois alvos de toque e indicadores de foco mesmo em tablet', () => {
  render(<Pagination label="Chamados" />);
  for (const button of screen.getAllByRole('button')) {
    expect(button).toHaveClass('ez-touch-target', 'ez-focus', 'shrink-0');
  }
});
