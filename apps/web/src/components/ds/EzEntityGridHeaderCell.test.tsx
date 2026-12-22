import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { EzEntityGrid } from './EzEntityGrid';

function renderOrganizations() {
  render(
    <EzEntityGrid
      tableLabel="Organizações"
      columns={[{ accessorKey: 'name', header: 'Nome', size: 115 }]}
      data={[
        { id: '1', name: 'Sul' },
        { id: '2', name: 'Norte' },
      ]}
      enableColumnMenu
      enableColumnFilters
      enableKeyboardNavigation
    />,
  );
  return screen.getByRole('columnheader', { name: 'Nome' });
}

it('ordena com Enter e Espaço e anuncia a direção sem mudar o nome da coluna', async () => {
  const user = userEvent.setup();
  const header = renderOrganizations();
  const sort = within(header).getByRole('button', { name: 'Ordenar por Nome' });
  sort.focus();
  await user.keyboard('{Enter}');
  expect(header).toHaveAttribute('aria-sort', 'ascending');
  expect(screen.getAllByRole('cell')[0]).toHaveTextContent('Norte');
  await user.keyboard(' ');
  expect(header).toHaveAttribute('aria-sort', 'descending');
  expect(screen.getAllByRole('cell')[0]).toHaveTextContent('Sul');
  expect(header).toHaveAccessibleName('Nome');
});

it.each([
  ['Filtrar por Nome', 'dialog', 1],
  ['Menu da coluna Nome', 'menu', 2],
] as const)(
  'alcança %s com Tab sem ordenar a grade',
  async (name, popup, tabs) => {
    const user = userEvent.setup();
    const header = renderOrganizations();
    const action = within(header).getByRole('button', { name });
    expect(action).toHaveAttribute('aria-haspopup', popup);
    expect(action).toHaveAttribute('aria-expanded', 'false');
    expect(action).toHaveClass('ez-touch-target', 'ez-focus-inset');
    within(header).getByRole('button', { name: 'Ordenar por Nome' }).focus();
    for (let i = 0; i < tabs; i++) await user.tab();
    expect(action).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole(popup)).toBeVisible();
    expect(action).toHaveAttribute('aria-expanded', 'true');
    expect(header).not.toHaveAttribute('aria-sort');
    expect(screen.getAllByRole('cell')[0]).toHaveTextContent('Sul');
    await user.keyboard('{Escape}');
    expect(action).toHaveAttribute('aria-expanded', 'false');
  },
);
