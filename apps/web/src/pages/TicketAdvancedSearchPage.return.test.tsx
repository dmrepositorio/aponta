import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { TicketAdvancedSearchPage } from './TicketAdvancedSearchPage';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(async () => ({ data: [] })) },
}));

function openSearch(query: string) {
  const router = createMemoryRouter(
    [
      { path: '/tickets/search', element: <TicketAdvancedSearchPage /> },
      { path: '/', element: <div>Chamados</div> },
    ],
    { initialEntries: [`/tickets/search?${query}`] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  async function apply() {
    await user.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(router.state.location.pathname).toBe('/');
    return Object.fromEntries(
      new URLSearchParams(router.state.location.search),
    );
  }
  return { user, router, apply };
}

const context = 'sortBy=priority&sortDir=asc&limit=50&page=2';

it('volta para a página e consulta originais mesmo após limpar o rascunho', async () => {
  const query = `view=list&search=rede+%26+VPN&${context}&mine=true`;
  const { user, router } = openSearch(query);
  await user.click(screen.getByRole('button', { name: 'Limpar' }));
  await user.click(screen.getByRole('link', { name: 'Voltar para Tickets' }));
  expect(router.state.location).toMatchObject({
    pathname: '/',
    search: `?${query}`,
  });
});

it.each(['list', 'kanban'])(
  'refina a prioridade em %s preservando a pesquisa mas reiniciando a página',
  async (view) => {
    const { user, apply } = openSearch(
      `view=${view}&search=rede+%26+VPN&${context}`,
    );
    await user.selectOptions(
      screen.getByLabelText('Prioridade', { selector: 'select' }),
      'HIGH',
    );
    expect(await apply()).toEqual({
      view,
      search: 'rede & VPN',
      sortBy: 'priority',
      sortDir: 'asc',
      limit: '50',
      priority: 'HIGH',
    });
  },
);

it('edita a busca livre sem misturar o filtro de título', async () => {
  const { user, apply } = openSearch('search=rede&titleContains=wifi');
  const search = screen.getByLabelText('Busca livre');
  expect(search).toHaveValue('rede');
  await user.clear(search);
  await user.type(search, '  sinal  ');
  expect(await apply()).toEqual({ search: 'sinal', titleContains: 'wifi' });
});

it('Limpar permite retirar o último termo e manter apenas a configuração da lista', async () => {
  const { user, apply } = openSearch(`view=list&search=rede&${context}`);
  await user.click(screen.getByRole('button', { name: 'Limpar' }));
  expect(screen.getByLabelText('Busca livre')).toHaveValue('');
  expect(await apply()).toEqual({
    view: 'list',
    sortBy: 'priority',
    sortDir: 'asc',
    limit: '50',
  });
});

it('a visualização, ordenação e paginação sozinhas não iniciam uma pesquisa', async () => {
  const { user, router } = openSearch(`view=kanban&${context}`);
  await user.click(screen.getByRole('button', { name: 'Buscar' }));
  expect(screen.getByText('Preencha ao menos um filtro')).toBeVisible();
  expect(router.state.location.pathname).toBe('/tickets/search');
});

it('preserva as colunas ao refinar pelo número do ticket', async () => {
  const columnFilters = JSON.stringify({
    client: ['', 'São José'],
    agent: ['Ana'],
  });
  const { user, apply } = openSearch(
    new URLSearchParams({ view: 'list', page: '2', columnFilters }).toString(),
  );
  await user.type(screen.getByLabelText('Número do ticket'), '003');
  expect(await apply()).toEqual({ view: 'list', columnFilters, number: '003' });
});
