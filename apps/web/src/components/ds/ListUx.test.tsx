import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { EzEntityGrid } from './EzEntityGrid';

const clients = [
  { id: 'a', name: 'Aurora' },
  { id: 'b', name: 'Boreal' },
  { id: 'c', name: 'Cedro' },
];
function listing(onSelectionChange = vi.fn(), data = clients, open = vi.fn()) {
  return (
    <EzEntityGrid
      tableLabel="Clientes"
      columns={[
        {
          accessorKey: 'name',
          header: 'Nome',
          cell: ({ row }) => (
            <button type="button" onClick={() => open(row.original.id)}>
              {row.original.name}
            </button>
          ),
        },
      ]}
      data={data}
      getRowId={(client) => client.id}
      pageSize={2}
      selectable
      enableKeyboardNavigation
      onSelectionChange={onSelectionChange}
    />
  );
}

function checkbox(name: string) {
  return within(screen.getByText(name).closest('tr')!).getByRole('checkbox');
}

it('mantém a seleção por identidade ao reordenar e mudar de página', async () => {
  const user = userEvent.setup();
  const selected = vi.fn();
  const { rerender } = render(listing(selected));
  await user.click(checkbox('Aurora'));
  rerender(listing(selected, [clients[1], clients[0], clients[2]]));
  expect(checkbox('Aurora')).toBeChecked();
  expect(checkbox('Boreal')).not.toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Próxima página' }));
  await user.click(checkbox('Cedro'));
  expect(selected).toHaveBeenLastCalledWith([clients[0], clients[2]]);
});

it('retira a seleção escondida ao aplicar filtro da coluna e devolve o foco', async () => {
  const user = userEvent.setup();
  const selected = vi.fn();
  render(listing(selected));
  await user.click(checkbox('Aurora'));
  const trigger = screen.getByTestId('ez-grid-column-filter-name');
  await user.click(trigger);
  await user.click(screen.getByTestId('ez-grid-column-filter-item-Aurora'));
  await user.click(screen.getByTestId('ez-grid-column-filter-apply'));
  expect(selected).toHaveBeenLastCalledWith([]);
  expect(trigger).toHaveFocus();
});

it('leva à busca pelo teclado e Escape retorna ao filtro', async () => {
  const user = userEvent.setup();
  render(listing());
  const trigger = screen.getByTestId('ez-grid-column-filter-name');
  trigger.focus();
  await user.keyboard('{Enter}');
  expect(
    screen.getByRole('textbox', { name: 'Pesquisar valores' }),
  ).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
});

it('permite percorrer o menu por setas e sair por Escape', async () => {
  const user = userEvent.setup();
  render(listing());
  const trigger = screen.getByTestId('ez-grid-column-menu-name');
  trigger.focus();
  await user.keyboard('{Enter}');
  const options = screen.getAllByRole('menuitem');
  expect(options[0]).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(options[1]).toHaveFocus();
  await user.keyboard('{End}');
  expect(options.at(-1)).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
});

it('Espaço na ação da linha abre apenas o cadastro', async () => {
  const user = userEvent.setup();
  const open = vi.fn();
  render(listing(vi.fn(), clients, open));
  await user.click(screen.getByText('Aurora'));
  open.mockClear();
  await user.keyboard(' ');
  expect(open).toHaveBeenCalledWith('a');
  expect(checkbox('Aurora')).not.toBeChecked();
});

it('oferece áreas de toque para seleção e nome legível para o índice', () => {
  render(<EzEntityGrid {...listing().props} showRowNumbers />);
  for (const input of screen.getAllByRole('checkbox')) {
    expect(input.closest('label')).toHaveClass('ez-touch-target');
  }
  expect(
    screen.getByRole('button', { name: 'Menu da coluna Número da linha' }),
  ).toBeInTheDocument();
});
