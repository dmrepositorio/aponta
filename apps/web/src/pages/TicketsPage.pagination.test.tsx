import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { TicketsPage } from './TicketsPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));

function Location() {
  const { pathname, search } = useLocation();
  return <div data-testid="address">{pathname + search}</div>;
}
const address = () =>
  new URL(screen.getByTestId('address').textContent!, 'https://example.org');
function openList(query: string, total = 55) {
  const requests: Record<string, unknown>[] = [];
  vi.mocked(api.get).mockImplementation(async (url, config) => {
    const params = config?.params as { page: number; limit: number };
    const { page, limit } = params ?? {};
    if (url === '/tickets/column-values')
      return {
        data:
          (config?.params as { column: string }).column === 'status'
            ? [
                { value: 'OPEN', count: 12 },
                { value: 'CLOSED', count: 2 },
              ]
            : [
                { value: 'Aurora', count: 20 },
                { value: 'Boreal', count: 12 },
                { value: 'Cedro', count: 23 },
              ],
      };
    if (url !== '/tickets' || limit === 1) return { data: {} };
    requests.push(params);
    const totalPages = Math.ceil(total / limit);
    const tickets =
      page > totalPages
        ? []
        : [
            {
              id: 't',
              title: 'Rede ' + page,
              protocol: 'AP-01',
              priority: 'HIGH',
              status: 'OPEN',
              createdAt: '2026-01-01',
              updatedAt: '2026-01-01',
            },
          ];
    return {
      data: { data: tickets, meta: { total, totalPages, page, limit } },
    };
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={['/?view=list&' + query]}>
        <Location />
        <Routes>
          <Route path="/" element={<TicketsPage />} />
          <Route path="/tickets/search" element={null} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { requests, user: userEvent.setup() };
}
it('usa o total remoto, preserva a ordem e reinicia ao trocar o limite e limpar', async () => {
  const { user, requests } = openList(
    'page=2&limit=10&search=rede&sortBy=title&sortDir=asc',
  );
  await screen.findByText('Rede 2');
  expect(requests.at(-1)).toMatchObject({
    page: 2,
    limit: 10,
    search: 'rede',
    sortBy: 'title',
    sortDir: 'asc',
  });
  const nav = within(
    screen.getByRole('navigation', { name: 'Paginação de chamados' }),
  );
  expect(nav.getByRole('status')).toHaveTextContent('11-20 de 55');
  await user.click(nav.getByRole('combobox', { name: /Linhas por página/ }));
  await user.click(screen.getByRole('option', { name: '50' }));
  await screen.findByText('Rede 1');
  expect(nav.getByRole('status')).toHaveTextContent('1-50 de 55');
  await user.click(nav.getByRole('button', { name: /Próxima/ }));
  await screen.findByText('Rede 2');
  expect(nav.getByRole('status')).toHaveTextContent('51-55 de 55');
  await user.click(screen.getByRole('button', { name: 'Redefinir filtros' }));
  await waitFor(() =>
    expect(requests.at(-1)).toMatchObject({
      page: 1,
      limit: 50,
      sortBy: 'title',
      sortDir: 'asc',
    }),
  );
  expect(Object.fromEntries(address().searchParams)).toEqual({
    view: 'list',
    limit: '50',
    sortBy: 'title',
    sortDir: 'asc',
  });
});
it('envia o contexto da lista à busca avançada', async () => {
  const { user } = openList(
    'search=rede&page=2&limit=10&sortBy=title&sortDir=desc',
  );
  await screen.findByText('Rede 2');
  await user.click(screen.getByRole('button', { name: 'Busca avançada' }));
  expect(address().pathname).toBe('/tickets/search');
  expect(Object.fromEntries(address().searchParams)).toEqual({
    view: 'list',
    search: 'rede',
    page: '2',
    limit: '10',
    sortBy: 'title',
    sortDir: 'desc',
  });
});
it('corrige um link antigo para a última página disponível', async () => {
  const { requests } = openList('page=8&search=rede');
  // A consulta começa antes de o roteador confirmar a nova URL.
  await waitFor(() => expect(address().searchParams.get('page')).toBe('3'));
  expect(await screen.findByText('Rede 3')).toBeInTheDocument();
  expect(requests.map((r) => r.page)).toEqual([8, 3]);
});

it('leva o texto recém-digitado à busca avançada mesmo antes dos 400 ms', async () => {
  const { user } = openList('page=2&search=rede');
  await screen.findByText('Rede 2');
  await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), ' local');
  await user.click(screen.getByRole('button', { name: 'Busca avançada' }));
  expect(address().searchParams.get('search')).toBe('rede local');
  expect(address().searchParams.has('page')).toBe(false);
});

it('combina valores de colunas na API e na URL e permite cancelar ou limpar', async () => {
  const { user, requests } = openList(
    'page=2&limit=10&sortBy=title&sortDir=asc',
  );
  await screen.findByText('Rede 2');
  const client = screen.queryByRole('button', { name: 'Filtrar Cliente' });
  expect(client).toBeInTheDocument();
  await user.click(client!);
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Filtrar Cliente' }),
  );
  await user.click(await dialog.findByRole('checkbox', { name: /Aurora.*20/ }));
  await user.type(dialog.getByRole('textbox'), 'bor');
  await user.click(dialog.getByRole('checkbox', { name: /Boreal/ }));
  await user.click(dialog.getByRole('button', { name: 'Aplicar' }));
  const selected = () =>
    JSON.parse(address().searchParams.get('columnFilters') ?? '{}');
  await waitFor(() =>
    expect(selected()).toEqual({ client: ['Aurora', 'Boreal'] }),
  );
  expect(requests.at(-1)).toMatchObject({
    page: 1,
    limit: 10,
    sortBy: 'title',
    columnFilters: JSON.stringify(selected()),
  });
  await user.click(screen.getByRole('button', { name: 'Filtrar Status' }));
  await user.click(await screen.findByRole('checkbox', { name: /Aberto/ }));
  await user.click(screen.getByRole('button', { name: 'Aplicar' }));
  await waitFor(() =>
    expect(selected()).toEqual({
      client: ['Aurora', 'Boreal'],
      status: ['OPEN'],
    }),
  );
  await user.click(client!);
  expect(await screen.findByRole('checkbox', { name: /Boreal/ })).toBeChecked();
  await user.click(screen.getByRole('checkbox', { name: /Boreal/ }));
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(selected().client).toHaveLength(2);
  await user.click(client!);
  await user.click(await screen.findByRole('button', { name: 'Limpar' }));
  expect(selected()).toEqual({ status: ['OPEN'] });
  await user.click(
    screen.getByRole('button', { name: /Remover filtro Status/ }),
  );
  expect(selected()).toEqual({});
});
