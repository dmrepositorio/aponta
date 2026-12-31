import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TicketKanbanNavigation } from './TicketKanbanNavigation';

const columns = [
  'Aberto',
  'Em andamento',
  'Escalonado',
  'Cliente',
  'Aprovação',
  'Terceiros',
  'Sankhya',
  'Resolvido',
  'Fechado',
].map((label, i) => ({
  id: String(i),
  label,
  tickets: i === 2 ? [1, 2, 3] : i === 6 ? [4] : [],
}));
function Board({ start = 3 }: { start?: number }) {
  const [collapsed, setCollapsed] = useState(
    columns.slice(start).map((c) => c.id),
  );
  return (
    <TicketKanbanNavigation
      columns={columns}
      collapsed={collapsed}
      expand={(id) => setCollapsed((ids) => ids.filter((item) => item !== id))}
      toolbar={null}
    >
      {(visible) => (
        <div className="kanban-scroll" data-testid="board">
          {visible.map((c) => (
            <div key={c.id} data-column-id={c.id}>
              {c.label}
            </div>
          ))}
        </div>
      )}
    </TicketKanbanNavigation>
  );
}
function desktop() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  return userEvent.setup();
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const picker = () => screen.getByRole('button', { name: 'Escolher coluna' });
const search = () => screen.getByRole('searchbox', { name: 'Buscar coluna' });
it('resume as recolhidas e abre pelo teclado a ocupada sem duplicar as anteriores', async () => {
  const user = desktop();
  render(<Board />);
  expect(screen.getByText(/6 recolhidas.*1 chamado/)).toBeVisible();
  const board = screen.getByTestId('board');
  expect(board.children).toHaveLength(3);
  await user.click(picker());
  await user.type(search(), 'sAnK');
  const option = within(screen.getByRole('dialog')).getByRole('button', {
    name: /Sankhya.*Recolhida.*1/,
  });
  await user.tab();
  expect(option).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(board.children).toHaveLength(4);
  expect(within(board).getAllByText('Sankhya')).toHaveLength(1);
  expect(screen.getByText(/5 recolhidas.*0 chamados/)).toBeVisible();
});
it('recupera o quadro totalmente recolhido, busca sem acentos e restaura foco ao sair', async () => {
  const user = desktop();
  render(<Board start={0} />);
  await user.click(picker());
  await user.type(search(), 'nada');
  expect(screen.getByText('Nenhuma coluna encontrada')).toBeVisible();
  await user.keyboard('{Escape}');
  expect(picker()).toHaveFocus();
  await user.click(picker());
  expect(search()).toHaveValue('');
  await user.type(search(), 'aprovacao');
  await user.click(screen.getByRole('button', { name: /Aprovação.*0/ }));
  expect(screen.getByTestId('board')).toHaveTextContent('Aprovação');
});
