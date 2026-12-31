import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore, type Role } from '../stores/authStore';
import { TicketsPage } from './TicketsPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));

function openTickets(role: Role, url = '/', preference = {}) {
  useAuthStore.setState({
    token: 'test',
    user: { sub: role, email: 'test@example.test', role },
  });
  vi.mocked(api.get).mockImplementation(async (path, config) => {
    const unassigned =
      (config?.params as Record<string, unknown> | undefined)?.unassigned ===
      'true';
    if (path === '/me/screen-preferences/tickets-kanban')
      return { data: preference };
    if (path.startsWith('/me/screen-preferences/')) return { data: {} };
    if (path === '/service-desks')
      return { data: [{ id: 'desk', name: 'Suporte' }] };
    if (path === '/service-desks/desk/stages')
      return {
        data: [
          {
            id: 'stage',
            name: 'Triagem',
            position: 0,
            isInitial: true,
            isFinal: false,
            transitionToIds: [],
          },
        ],
      };
    if (path === '/tickets')
      return {
        data: {
          data: [
            {
              id: 't',
              protocol: 'TEST-1',
              indicators: {
                effectiveResolveDeadline: '2026-12-31T19:30:00.000Z',
              },
              title: unassigned ? 'Sem atendente' : 'Teste de perfil',
              status: 'OPEN',
              priority: 'HIGH',
              stageId: 'stage',
              serviceDeskId: 'desk',
              agentId: unassigned ? null : 'a',
              agent: unassigned ? null : { id: 'a', name: 'Ana' },
            },
          ],
          meta: { total: 1, page: 1, totalPages: 1, limit: 20 },
        },
      };
    throw new Error('GET inesperado ' + path);
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <TicketsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ user: null, token: null });
});

describe('Visão inicial por perfil', () => {
  it.each([
    ['AGENT', '/', 'Fila de atendimento', 'Aberto'],
    ['AGENT', '/?serviceDeskId=desk', 'Fila de atendimento', 'Triagem'],
    ['AGENT_MASTER', '/', 'Atendimento da equipe', 'Ana'],
    ['CLIENT_MASTER', '/?view=kanban', 'Chamados da empresa', 'Aberto'],
    ['ADMIN', '/', 'Chamados', 'Aberto'],
  ] as const)(
    '%s em %s abre o quadro esperado',
    async (role, url, title, column) => {
      openTickets(role, url);
      await screen.findByTestId('kanban-board');
      expect(screen.getByRole('heading', { name: column })).toBeVisible();
      expect(
        screen.getByRole('heading', { level: 1, name: title }),
      ).toBeVisible();
    },
  );
  it.each([
    ['CLIENT_MASTER', '/', 'Chamados da empresa'],
    ['CLIENT', '/?view=kanban', 'Minhas solicitações'],
    ['AGENT_MASTER', '/?view=list', 'Atendimento da equipe'],
  ] as const)('%s em %s abre a lista', async (role, url, title) => {
    openTickets(role, url);
    expect(
      await screen.findByRole('table', { name: 'Chamados' }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    expect(screen.queryByTestId('kanban-board')).not.toBeInTheDocument();
  });
  it('preserva a preferência do gestor sem gravar o padrão ao carregar', async () => {
    openTickets('AGENT_MASTER', '/?serviceDeskId=desk', { groupBy: 'stage' });
    await screen.findByTestId('kanban-board');
    expect(screen.getByRole('heading', { name: 'Triagem' })).toBeVisible();
    expect(api.put).not.toHaveBeenCalled();
  });
});

it('consulta e aplica o mesmo recorte da mesa nos atalhos do quadro', async () => {
  const user = userEvent.setup();
  openTickets('AGENT', '/?serviceDeskId=desk&search=perfil&page=2');
  const mine = await screen.findByRole('button', { name: /Meus chamados/ });
  await waitFor(() => expect(mine).toHaveTextContent('1'));
  const request = (limit: number) =>
    expect.objectContaining({
      params: expect.objectContaining({
        mine: 'true',
        search: 'perfil',
        serviceDeskId: 'desk',
        page: 1,
        limit,
      }),
    });
  expect(api.get).toHaveBeenCalledWith('/tickets', request(1));
  await user.click(mine);
  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith('/tickets', request(20)),
  );
  expect(mine).toHaveAttribute('aria-pressed', 'true');
  await user.click(mine);
  expect(mine).toHaveAttribute('aria-pressed', 'false');
});
it.each([
  ['CLIENT', 'Aguardam você'],
  ['CLIENT_MASTER', 'Em aberto'],
  ['AGENT_MASTER', 'Sem responsável'],
] as const)('%s exibe contagem do servidor para %s', async (role, label) => {
  openTickets(role);
  expect(
    await screen.findByRole('button', { name: new RegExp(label + ' 1') }),
  ).toBeVisible();
});

it('acompanha apenas as próprias solicitações sem mover e retorna à lista', async () => {
  const user = userEvent.setup();
  openTickets('CLIENT', '/?search=perfil');
  await screen.findByRole('table');
  await user.click(screen.getByRole('button', { name: 'Acompanhar' }));
  const tracker = screen.getByRole('region', { name: 'Acompanhamento' });
  expect(
    within(tracker).getByRole('heading', { name: /Em acompanhamento/ }),
  ).toBeVisible();
  expect(
    within(tracker).getByRole('link', { name: /Teste de perfil/ }),
  ).toHaveAttribute('href', '/tickets/t');
  expect(
    within(tracker).queryByRole('button', { name: /Mover/ }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Ver lista' }));
  expect(screen.getByRole('searchbox')).toHaveValue('perfil');
  expect(screen.getByRole('table')).toBeVisible();
});
it('o Master mantém a alternância de Lista e Kanban em vez do acompanhamento pessoal', async () => {
  openTickets('CLIENT_MASTER', '/?view=list&acompanhar=1');
  await screen.findByRole('table');
  expect(
    screen.queryByRole('region', { name: 'Acompanhamento' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Kanban' })).toBeVisible();
});

it('mantém o total do quadro visível também no celular', async () => {
  openTickets('AGENT');
  const heading = screen.getByRole('heading', { level: 1 });
  const total = await within(heading).findByText('1');
  expect(total).not.toHaveClass('hidden');
  expect(total).not.toHaveClass('sr-only');
});

it('descarta o filtro de avatar que perdeu seu controle em Sem responsável', async () => {
  const user = userEvent.setup();
  openTickets('AGENT');
  const avatar = () => screen.findByRole('button', { name: 'Filtrar por Ana' });
  await user.click(await avatar());
  const shortcut = screen.getByRole('button', { name: /Sem responsável/ });
  await user.click(shortcut);
  expect(await screen.findByText('Sem atendente')).toBeVisible();
  await user.click(shortcut);
  expect(await avatar()).toHaveAttribute('aria-pressed', 'false');
});

it('remove os cartões anteriores enquanto a nova mesa está carregando', async () => {
  const user = userEvent.setup();
  openTickets('AGENT');
  await screen.findByText('Teste de perfil');
  const previous = vi.mocked(api.get).getMockImplementation()!;
  vi.mocked(api.get).mockImplementation((path, config) =>
    path === '/tickets' &&
    (config?.params as Record<string, unknown> | undefined)?.serviceDeskId ===
      'desk'
      ? new Promise(() => {})
      : previous(path, config),
  );
  await user.click(screen.getByRole('combobox', { name: 'Mesa' }));
  await user.click(await screen.findByRole('option', { name: /Suporte/ }));
  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith(
      '/tickets',
      expect.objectContaining({
        params: expect.objectContaining({ serviceDeskId: 'desk', limit: 20 }),
      }),
    ),
  );
  expect(screen.queryByText('Teste de perfil')).not.toBeInTheDocument();
});

it('pede o prazo vigente só na página, sem enriquecer contagens', async () => {
  openTickets('CLIENT', '/?acompanhar=1');
  const tracker = await screen.findByRole('region', { name: 'Acompanhamento' });
  const deadline = within(tracker).getByText(/Prazo ·/);
  expect(deadline.querySelector('time')).toHaveAttribute(
    'datetime',
    '2026-12-31T19:30:00.000Z',
  );
  const requests = vi
    .mocked(api.get)
    .mock.calls.filter(([path]) => path === '/tickets')
    .map(([, config]) => config?.params as Record<string, unknown>);
  expect(requests.find((query) => query.limit === 20)?.includeIndicators).toBe(
    'true',
  );
  expect(requests.some((query) => query.limit === 1)).toBe(true);
  expect(
    requests
      .filter((query) => query.limit === 1)
      .every((query) => !('includeIndicators' in query)),
  ).toBe(true);
});

it('explica os dois prazos de Vencidos por teclado e mouse só no Kanban web', async () => {
  const user = userEvent.setup();
  openTickets('AGENT_MASTER', '/?view=kanban');
  await screen.findByTestId('kanban-board');
  const late = screen.getByRole('button', { name: /Vencidos/ });
  const explanation =
    'Chamados abertos com prazo de resposta ou de resolução vencido.';
  expect(late).toHaveAccessibleDescription(explanation);
  await user.hover(late);
  expect(screen.getByRole('tooltip')).toHaveTextContent(explanation);
  await user.unhover(late);
  expect(screen.queryByRole('tooltip')).toBeNull();
  await user.click(screen.getByRole('button', { name: /Sem responsável/ }));
  await user.tab();
  expect(late).toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent(explanation);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(late).toHaveFocus();
});
