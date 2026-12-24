import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ReportsWorkloadTab } from './ReportsWorkloadTab';
import type { SortState } from './ReportsSortableTable';

const rows = [
  { agentId: '1', agentName: 'Zélia', totalMinutes: 1535 },
  { agentId: '2', agentName: 'Alice', totalMinutes: 25 },
  { agentId: '3', agentName: 'ZÉLIA Costa', totalMinutes: 61 },
];
const refetch = vi.fn();
function Panel({ error = null as Error | null }) {
  const [sort, setSort] = useState<SortState>(null);
  const query = {
    data: rows,
    isError: !!error,
    error,
    isLoading: false,
    isFetching: false,
    refetch,
  };
  return (
    <ReportsWorkloadTab
      workloadQ={query}
      workloadSort={sort}
      setWorkloadSort={setSort}
    />
  );
}

it('filtra sem acentos, soma os minutos visíveis e recupera uma busca vazia', async () => {
  const user = userEvent.setup();
  render(<Panel />);
  const input = screen.getByRole('searchbox', { name: 'Buscar atendente' });
  await user.type(input, 'zelia');
  expect(screen.queryByText('Alice')).toBeNull();
  expect(screen.getByRole('row', { name: /Total/ })).toHaveTextContent(
    '26h 36m',
  );
  await user.type(input, 'x');
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByText('Exportar relatório')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Limpar busca' }));
  expect(input).toHaveFocus();
  expect(screen.getByRole('row', { name: /Total/ })).toHaveTextContent(
    '27h 1m',
  );
});
it('restaura a ordem devolvida pela API e o foco sem apagar a pesquisa', async () => {
  const user = userEvent.setup();
  render(<Panel />);
  const input = screen.getByRole('searchbox');
  await user.type(input, 'zelia');
  const header = screen.getByRole('button', { name: 'Tempo Apontado' });
  await user.click(header);
  const first = () => within(screen.getByRole('table')).getAllByRole('row')[1];
  expect(first()).toHaveTextContent('ZÉLIA Costa');
  expect(screen.queryByText('Alice')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Restaurar ordem' }));
  expect(first()).toHaveTextContent('Zélia');
  expect(header).toHaveFocus();
  expect(input).toHaveValue('zelia');
  expect(rows[0].agentId).toBe('1');
  await user.click(screen.getByRole('button', { name: 'Exportar relatório' }));
  expect(screen.getByRole('dialog')).toHaveTextContent(/PDF.*Excel/);
});
it('em falha oculta os nomes anteriores e permite repetir a consulta', async () => {
  const user = userEvent.setup();
  render(<Panel error={new Error('interno')} />);
  expect(screen.queryByText('Alice')).toBeNull();
  expect(screen.queryByText('Exportar relatório')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(refetch).toHaveBeenCalledOnce();
});

it('omite dados e nova tentativa quando o acesso foi negado', () => {
  render(
    <Panel
      error={Object.assign(new Error(), {
        isAxiosError: true,
        response: { status: 403 },
      })}
    />,
  );
  expect(screen.getByText(/não tem permissão/)).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});
