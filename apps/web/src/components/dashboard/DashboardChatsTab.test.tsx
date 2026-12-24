import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { DashboardChatsTab } from './DashboardChatsTab';

function showChats(withSummary = false) {
  render(
    <DashboardChatsTab
      panelProps={() => ({
        role: 'tabpanel',
        id: 'chats',
        'aria-labelledby': 'tab-chats',
      })}
      summary={{
        openCount: 87,
        allChats: withSummary
          ? {
              inProgress: 0,
              waitingResponse: 3,
              avgWaitMinutes: 0,
              avgServiceMinutes: null,
            }
          : undefined,
        closedCount: 0,
        byStatus: {},
        slaBreachedCount: 0,
        avgResolutionMinutes: null,
        chatsByDepartment: ['Cobrança', 'Suporte'].map((department) => ({
          department,
          total: 0,
          inProgress: 0,
          waitingQueue: 0,
          waitingResponse: 0,
          avgWait: null,
          avgService: null,
        })),
        chatsByAgent: [
          { name: 'João', group: 'Operação', status: null, inProgress: 0 },
          { name: 'Ana', group: 'N2', status: 'online', inProgress: 1 },
        ],
      }}
    />,
  );
}

it('não apresenta chamados abertos como chats quando falta o resumo', () => {
  showChats();
  const totals = within(screen.getByTestId('card-todos-os-chats'));
  expect(totals.queryAllByText('87')).toHaveLength(0);
  expect(totals.queryAllByText('0')).toHaveLength(0);
  expect(
    screen.getByText(/indicadores de chat ainda não estão disponíveis/i),
  ).toBeInTheDocument();
});

it('filtra cada lista separadamente por nome ou grupo e recupera o foco', async () => {
  const user = userEvent.setup();
  showChats();
  const departments = screen.getByRole('searchbox', {
    name: 'Buscar departamento',
  });
  const agents = screen.getByRole('searchbox', {
    name: 'Buscar atendente ou grupo',
  });
  await user.type(departments, 'COBRANCA');
  expect(screen.queryByText('Suporte')).toBeNull();
  expect(screen.getByText('Cobrança')).toBeVisible();
  await user.type(agents, 'operacao');
  expect(screen.getByText('João')).toBeVisible();
  expect(screen.queryByText('Ana')).toBeNull();
  await user.clear(agents);
  await user.type(agents, 'joao');
  expect(screen.getByText('João')).toBeVisible();
  await user.type(agents, 'x');
  expect(screen.queryByText('João')).toBeNull();
  expect(screen.getByText('Nenhum atendente encontrado.')).toBeVisible();
  await user.click(
    screen.getByRole('button', { name: 'Limpar busca de atendentes' }),
  );
  expect(agents).toHaveFocus();
  expect(screen.getByText('Ana')).toBeVisible();
  expect(departments).toHaveValue('COBRANCA');
  expect(screen.queryByText('Suporte')).toBeNull();
});

it('preserva zeros, soma apenas chats e distingue médias ausentes', () => {
  showChats(true);
  const totals = within(screen.getByTestId('card-todos-os-chats'));
  expect(totals.getByText('0')).toBeVisible();
  expect(totals.getByText('0m')).toBeVisible();
  expect(totals.getAllByText('3')).toHaveLength(2);
  expect(totals.getByText('—')).toBeVisible();
});
