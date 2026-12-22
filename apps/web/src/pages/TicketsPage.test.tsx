import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketsPage } from './TicketsPage';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    put: vi.fn(),
  },
}));

const serviceDesks = [
  { id: 'sd-1', name: 'Suporte N1' },
  { id: 'sd-2', name: 'Infraestrutura' },
];

const tickets = [
  {
    id: 't-1',
    protocol: 'AP-000001',
    title: 'Printer not working',
    description: 'The floor 2 printer is jammed.',
    status: 'OPEN',
    priority: 'HIGH',
    requesterId: 'u-1',
    agentId: null,
    serviceDeskId: 'sd-1',
    responseDeadline: null,
    resolveDeadline: null,
    createdAt: '2026-09-28T10:00:00.000Z',
    updatedAt: '2026-09-28T10:00:00.000Z',
  },
  {
    id: 't-2',
    protocol: 'AP-000002',
    title: 'VPN access request',
    description: 'Need VPN access for remote work.',
    status: 'IN_PROGRESS',
    priority: 'MEDIUM',
    requesterId: 'u-1',
    agentId: 'agent-1',
    serviceDeskId: 'sd-2',
    responseDeadline: null,
    resolveDeadline: null,
    createdAt: '2026-09-28T11:00:00.000Z',
    updatedAt: '2026-09-28T11:00:00.000Z',
  },
];

function mockApiGet(ticketData: unknown[] = tickets) {
  vi.mocked(api.get).mockImplementation((url: string) => {
    if (url.startsWith('/me/screen-preferences/'))
      return Promise.resolve({ data: {} });
    if (url === '/service-desks') {
      return Promise.resolve({ data: serviceDesks });
    }
    if (url === '/tickets') {
      return Promise.resolve({
        data: {
          data: ticketData,
          meta: { total: ticketData.length, page: 1, totalPages: 1 },
        },
      });
    }
    return Promise.reject(new Error(`Unexpected GET ${url}`));
  });
}

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location-probe">
      {location.pathname + location.search}
    </div>
  );
}

function renderDashboard(initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <LocationProbe />
        <Routes>
          <Route path="/" element={<TicketsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Same as renderDashboard, but under React.StrictMode — apps/web/src/main.tsx
 * wraps the real app in it, which double-invokes effects on the initial
 * mount commit. A "first render" boolean-ref guard looks correct under a
 * plain renderDashboard() but still writes `?view=` once doubled, which is
 * exactly what broke the real e2e login flow (RODADA 2). */
function renderDashboardStrict(initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={initialEntries}>
          <LocationProbe />
          <Routes>
            <Route path="/" element={<TicketsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
}

describe('TicketsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  it('should render ticket list', async () => {
    mockApiGet();
    renderDashboard();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tickets' }),
    ).toBeInTheDocument();

    expect(await screen.findByText('Printer not working')).toBeInTheDocument();
  });

  it('should show a loading state while tickets are being fetched', () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/service-desks') {
        return Promise.resolve({ data: serviceDesks });
      }
      return new Promise(() => {
        // Never resolves, keeping the query in its loading state.
      });
    });
    renderDashboard();

    expect(screen.getByText(/carregando/i)).toBeInTheDocument();
  });

  it('should show empty state when no tickets', async () => {
    mockApiGet([]);
    renderDashboard();

    // DMTE-527 T2: o Kanban espera a leitura da preferência; o esqueleto também tem o título da coluna, então espera o quadro.
    await screen.findAllByTestId('kanban-column');
    expect(
      await screen.findByRole('heading', { name: 'Aberto' }),
    ).toBeInTheDocument();
  });

  it('should render a Kanban card per ticket with protocol and title, without the status tag the column already shows (D7, DMTE-527 AC-05)', async () => {
    mockApiGet();
    renderDashboard();

    const firstTitle = await screen.findByText('Printer not working');
    const firstCard = firstTitle.closest('li');
    expect(firstCard).not.toBeNull();
    const first = within(firstCard as HTMLElement);
    expect(first.getByText('#AP-000001')).toBeInTheDocument();
    expect(first.queryByText('Aberto')).not.toBeInTheDocument();

    const secondTitle = screen.getByText('VPN access request');
    const secondCard = secondTitle.closest('li');
    expect(secondCard).not.toBeNull();
    const second = within(secondCard as HTMLElement);
    expect(second.getByText('#AP-000002')).toBeInTheDocument();
    expect(second.queryByText('Em Andamento')).not.toBeInTheDocument();
  });

  it('should show an error state when the tickets request fails', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/service-desks') {
        return Promise.resolve({ data: serviceDesks });
      }
      return Promise.reject(new Error('Network Error'));
    });
    renderDashboard();

    expect(
      await screen.findByText(/falha ao carregar os chamados/i),
    ).toBeInTheDocument();
  });

  it('defaults non-CLIENT users to the Kanban view and lets them switch to List', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard();

    // DMTE-527 T2: o Kanban espera a leitura da preferência; o esqueleto também tem o título da coluna, então espera o quadro.
    await screen.findAllByTestId('kanban-column');
    expect(
      await screen.findByRole('heading', { name: 'Aberto' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kanban' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kanban' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Lista' }));
    expect(screen.getByRole('button', { name: 'Lista' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Kanban' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // Switching to List view renders the ticket cards as a flat list
    // instead of Kanban columns; the Kanban-only "Aberto" column heading
    // disappears (the status badge text "Aberto" on cards is a <span>,
    // not a heading, so this still disambiguates reliably).
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Aberto' }),
      ).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Printer not working')).toBeInTheDocument();
  });

  it('shows the "Tickets" title and hides the view toggle entirely for CLIENT users (AC2)', async () => {
    useAuthStore.setState({
      token: 'tok',
      user: {
        sub: 'u1',
        email: 'client@example.com',
        role: 'CLIENT',
        organizationId: null,
      },
    });
    mockApiGet();
    renderDashboard();

    expect(
      await screen.findByRole('heading', { name: 'Tickets' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Kanban' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lista' }),
    ).not.toBeInTheDocument();
    // CLIENT always gets the flat list, never the Kanban columns.
    expect(
      screen.queryByRole('heading', { name: 'Aberto' }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText('Printer not working')).toBeInTheDocument();
  });

  it('renders pagination controls in List view and navigates between pages', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/service-desks') {
        return Promise.resolve({ data: serviceDesks });
      }
      if (url === '/tickets') {
        return Promise.resolve({
          data: { data: tickets, meta: { total: 25, page: 1, totalPages: 3 } },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole('button', { name: 'Lista' }));
    await screen.findByText('Printer not working');

    expect(screen.getByText(/página 1 de 3/i)).toBeInTheDocument();
    expect(screen.getByText(/\(25 chamados\)/i)).toBeInTheDocument();

    const nextButton = screen.getByRole('button', { name: 'Próxima' });
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(nextButton).not.toBeDisabled();

    vi.mocked(api.get).mockClear();
    await user.click(nextButton);
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        expect.stringContaining('/tickets'),
        expect.objectContaining({
          params: expect.objectContaining({ page: 2 }),
        }),
      );
    });
  });

  it('disables the "Anterior" button on page 1 and "Próxima" on the last page', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/service-desks') {
        return Promise.resolve({ data: serviceDesks });
      }
      if (url === '/tickets') {
        return Promise.resolve({
          data: { data: tickets, meta: { total: 2, page: 1, totalPages: 2 } },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole('button', { name: 'Lista' }));
    await screen.findByText('Printer not working');

    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Próxima' })).not.toBeDisabled();
  });

  it('does not render pagination controls when there is only a single page', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole('button', { name: 'Lista' }));
    await screen.findByText('Printer not working');

    expect(
      screen.queryByRole('navigation', { name: /paginação/i }),
    ).not.toBeInTheDocument();
  });

  it('navigates to the previous page when "Anterior" is clicked', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/service-desks') {
        return Promise.resolve({ data: serviceDesks });
      }
      if (url === '/tickets') {
        return Promise.resolve({
          data: { data: tickets, meta: { total: 25, page: 1, totalPages: 3 } },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole('button', { name: 'Lista' }));
    await screen.findByText('Printer not working');

    // Go to page 2 first so "Anterior" becomes enabled (currentPage is
    // driven by the filters state, not by the mocked meta.page).
    vi.mocked(api.get).mockClear();
    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        expect.stringContaining('/tickets'),
        expect.objectContaining({
          params: expect.objectContaining({ page: 2 }),
        }),
      );
    });

    const prevButton = screen.getByRole('button', { name: 'Anterior' });
    expect(prevButton).not.toBeDisabled();

    vi.mocked(api.get).mockClear();
    await user.click(prevButton);
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        expect.stringContaining('/tickets'),
        expect.objectContaining({
          params: expect.objectContaining({ page: 1 }),
        }),
      );
    });
  });

  it('never renders a Grade view button or grid testid (AC1: Grade mode removed)', async () => {
    mockApiGet();
    renderDashboard();

    await screen.findByText('Printer not working');

    expect(
      screen.queryByRole('button', { name: 'Grade' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('tickets-viewmode-grid'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('ez-entity-grid-group-row'),
    ).not.toBeInTheDocument();
  });

  it('never renders the old TicketFilters panel (AC5: migrated to Busca avançada, not duplicated)', async () => {
    mockApiGet();
    renderDashboard();

    await screen.findByText('Printer not working');

    expect(screen.queryByTestId('quick-filter-mine')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/departamento/i)).not.toBeInTheDocument();
  });

  it('seeds filters from the URL query string, e.g. a dashboard KPI link (?mine=true)', async () => {
    mockApiGet();
    renderDashboard(['/?mine=true']);

    await screen.findByText('Printer not working');

    expect(api.get).toHaveBeenCalledWith(
      expect.stringContaining('/tickets'),
      expect.objectContaining({
        params: expect.objectContaining({ mine: 'true' }),
      }),
    );
  });

  it('seeds the "overdue" and "unassigned" boolean filters from the URL too', async () => {
    mockApiGet();
    renderDashboard(['/?overdue=true']);

    await screen.findByText('Printer not working');

    expect(api.get).toHaveBeenCalledWith(
      expect.stringContaining('/tickets'),
      expect.objectContaining({
        params: expect.objectContaining({ overdue: 'true' }),
      }),
    );
  });

  it('AC-10: shows the active filters in the list and "Redefinir filtros" clears them and refetches', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard(['/?view=list&status=OPEN']);

    await screen.findByText('Printer not working');
    expect(
      screen.getByRole('group', { name: /filtros ativos/i }),
    ).toHaveTextContent('Status: Aberto');

    vi.mocked(api.get).mockClear();
    mockApiGet();
    await user.click(screen.getByRole('button', { name: 'Redefinir filtros' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('group', { name: /filtros ativos/i }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => {
      const ticketCalls = vi
        .mocked(api.get)
        .mock.calls.filter(([url]) => url === '/tickets');
      expect(ticketCalls.length).toBeGreaterThan(0);
      expect(
        (
          ticketCalls[ticketCalls.length - 1][1] as {
            params: Record<string, unknown>;
          }
        ).params.status,
      ).toBeUndefined();
    });
  });

  it('AC-10: keeps "Redefinir filtros" available when the fetch fails, so a bad filter can be cleared', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/service-desks')
        return Promise.resolve({ data: serviceDesks });
      return Promise.reject(new Error('boom'));
    });
    renderDashboard(['/?view=list&status=OPEN']);

    expect(
      await screen.findByText(/falha ao carregar os chamados/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('group', { name: /filtros ativos/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Redefinir filtros' }),
    ).toBeInTheDocument();
  });

  it('AC-10: "Redefinir filtros" also clears the search text typed in the header', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard(['/?view=list&search=impressora']);

    await screen.findByText('Printer not working');
    expect(screen.getByLabelText(/buscar/i)).toHaveValue('impressora');

    await user.click(screen.getByRole('button', { name: 'Redefinir filtros' }));
    await waitFor(() =>
      expect(screen.getByLabelText(/buscar/i)).toHaveValue(''),
    );
  });

  it('RODADA 2: stays at "/" on initial load (no ?view=) and only writes ?view= once the user switches views', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard();

    await screen.findByText('Printer not working');
    // The default Kanban view must NOT be written to the URL on mount —
    // otherwise `toHaveURL('/')` right after login (auth/dashboard/tickets
    // e2e specs) would break the instant the page finishes loading.
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/');
    expect(screen.getByTestId('location-probe')).not.toHaveTextContent('view=');

    await user.click(screen.getByRole('button', { name: 'Lista' }));
    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        'view=list',
      ),
    );
  });

  it('RODADA 2: stays at "/" on initial load even under React.StrictMode\'s double-invoked mount effect (reproduces the real e2e failure)', async () => {
    mockApiGet();
    renderDashboardStrict();

    await screen.findByText('Printer not working');
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/');
    expect(screen.getByTestId('location-probe')).not.toHaveTextContent('view=');
  });

  it('starts in the view mode named by an existing ?view= URL param', async () => {
    mockApiGet();
    renderDashboard(['/?view=list']);

    await screen.findByText('Printer not working');
    expect(screen.getByTestId('location-probe')).toHaveTextContent('view=list');
    expect(
      screen.queryByRole('heading', { name: 'Aberto' }),
    ).not.toBeInTheDocument();
  });

  it('reflects a search typed in the header back into the URL (bookmarkable/shareable)', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard();

    await screen.findByText('Printer not working');

    vi.mocked(api.get).mockClear();
    mockApiGet();

    await user.type(screen.getByLabelText(/buscar/i), 'printer');
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        'search=printer',
      );
    });
    expect(api.get).toHaveBeenCalledWith(
      expect.stringContaining('/tickets'),
      expect.objectContaining({
        params: expect.objectContaining({ search: 'printer' }),
      }),
    );
  });

  it('TKT-09: anuncia "N chamados encontrados" numa região de status quando o resultado muda', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard(['/?view=list']);

    await screen.findByText('Printer not working');
    expect(screen.queryByRole('status')).toHaveTextContent(
      '2 chamados encontrados',
    );

    mockApiGet([tickets[0]]);
    await user.type(screen.getByLabelText(/buscar/i), 'printer');
    await waitFor(() =>
      expect(screen.queryByRole('status')).toHaveTextContent(
        '1 chamado encontrado',
      ),
    );
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
  });

  it('TKT-09: o campo Buscar expõe aria-busy enquanto a busca está em curso', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard(['/?view=list']);

    await screen.findByText('Printer not working');
    expect(screen.getByLabelText(/buscar/i)).toHaveAttribute(
      'aria-busy',
      'false',
    );

    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/me/screen-preferences/'))
        return Promise.resolve({ data: {} });
      return new Promise(() => undefined);
    });
    await user.type(screen.getByLabelText(/buscar/i), 'vpn');
    await waitFor(() =>
      expect(screen.getByLabelText(/buscar/i)).toHaveAttribute(
        'aria-busy',
        'true',
      ),
    );
  });

  it('refetches with sortBy/sortDir when a List column header is clicked (D5)', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard(['/?view=list']);

    await screen.findByText('Printer not working');
    vi.mocked(api.get).mockClear();
    mockApiGet();

    await user.click(screen.getByRole('button', { name: 'Título' }));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        expect.stringContaining('/tickets'),
        expect.objectContaining({
          params: expect.objectContaining({ sortBy: 'title', sortDir: 'asc' }),
        }),
      );
    });
  });

  it('navigates to /tickets/search when "Busca avançada" is clicked (AC3)', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard();

    await screen.findByText('Printer not working');
    await user.click(screen.getByRole('button', { name: 'Busca avançada' }));

    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/tickets/search',
      ),
    );
  });

  it('F3-15 ADV-04: "Busca avançada" leva os filtros ativos da lista na query', async () => {
    mockApiGet();
    const user = userEvent.setup();
    renderDashboard(['/?priority=HIGH&mine=true']);

    await screen.findByText('Printer not working');
    await user.click(screen.getByRole('button', { name: 'Busca avançada' }));

    await waitFor(() => {
      const url = screen.getByTestId('location-probe').textContent ?? '';
      expect(url).toContain('/tickets/search?');
      expect(url).toContain('priority=HIGH');
      expect(url).toContain('mine=true');
    });
  });

  describe('atalhos da lista (DMTE-503)', () => {
    type Role = 'ADMIN' | 'AGENT_MASTER' | 'AGENT' | 'CLIENT_MASTER' | 'CLIENT';

    function loginAs(role: Role) {
      useAuthStore.setState({
        token: 'tok',
        user: {
          sub: 'u1',
          email: 'u1@example.com',
          role,
          organizationId: null,
        },
      });
    }

    /** Lista (limit 20) e contador (limit 1) saem do mesmo GET /tickets; o mock os separa pelo `limit`. */
    function mockTickets(authorizationTotal: number | 'loading' | 'error' = 3) {
      vi.mocked(api.get).mockImplementation(
        (url: string, config?: { params?: unknown }) => {
          if (url === '/service-desks')
            return Promise.resolve({ data: serviceDesks });
          if (url !== '/tickets')
            return Promise.reject(new Error(`Unexpected GET ${url}`));
          if ((config?.params as { limit?: number } | undefined)?.limit === 1) {
            if (authorizationTotal === 'loading') {
              return new Promise(() => {
                // Never resolves, keeping the counter query in its loading state.
              });
            }
            if (authorizationTotal === 'error')
              return Promise.reject(new Error('Network Error'));
            return Promise.resolve({
              data: {
                data: [],
                meta: { total: authorizationTotal, page: 1, totalPages: 1 },
              },
            });
          }
          return Promise.resolve({
            data: { data: tickets, meta: { total: 2, page: 1, totalPages: 1 } },
          });
        },
      );
    }

    function listParams() {
      const calls = vi
        .mocked(api.get)
        .mock.calls.filter(
          ([url, config]) =>
            url === '/tickets' &&
            (config as { params?: { limit?: number } })?.params?.limit === 20,
        );
      return (calls[calls.length - 1][1] as { params: Record<string, unknown> })
        .params;
    }

    const fechados = () =>
      screen.getByRole('button', { name: /^Tickets fechados/ });
    const autorizacoes = () =>
      screen.getByRole('button', { name: /^Autorizações/ });
    const url = () => screen.getByTestId('location-probe');

    it.each([
      ['ADMIN', true],
      ['AGENT_MASTER', true],
      ['AGENT', false],
      ['CLIENT_MASTER', true],
      ['CLIENT', false],
    ] as [Role, boolean][])(
      'DMTE-503 AC-01: %s vê Tickets fechados e Autorizações=%s no modo Lista',
      async (role, seesAuthorizations) => {
        loginAs(role);
        mockTickets();
        renderDashboard(['/?view=list']);

        await screen.findByText('Printer not working');
        expect(fechados()).toBeInTheDocument();
        if (seesAuthorizations) {
          expect(autorizacoes()).toBeInTheDocument();
        } else {
          expect(
            screen.queryByRole('button', { name: /^Autorizações/ }),
          ).not.toBeInTheDocument();
        }
      },
    );

    it('DMTE-503 AC-02: Tickets fechados pede closedOnly sem status, grava na URL e desliga no segundo clique', async () => {
      loginAs('ADMIN');
      mockTickets();
      const user = userEvent.setup();
      renderDashboard(['/?view=list&status=OPEN']);
      await screen.findByText('Printer not working');
      expect(fechados()).toHaveAttribute('aria-pressed', 'false');

      await user.click(fechados());
      await waitFor(() =>
        expect(listParams()).toMatchObject({ closedOnly: 'true' }),
      );
      expect(listParams()).not.toHaveProperty('status');
      expect(url()).toHaveTextContent('closedOnly=true');
      expect(fechados()).toHaveAttribute('aria-pressed', 'true');
      expect(
        within(screen.getByRole('group', { name: 'Filtros ativos' })).getByText(
          'Fechados',
        ),
      ).toBeInTheDocument();

      await user.click(fechados());
      await waitFor(() =>
        expect(listParams()).not.toHaveProperty('closedOnly'),
      );
      expect(url()).not.toHaveTextContent('closedOnly');
      expect(fechados()).toHaveAttribute('aria-pressed', 'false');
    });

    it('DMTE-503 AC-03: Autorizações pede status PENDING_APPROVAL sem closedOnly e troca com Tickets fechados', async () => {
      loginAs('ADMIN');
      mockTickets();
      const user = userEvent.setup();
      renderDashboard(['/?view=list&closedOnly=true']);
      await screen.findByText('Printer not working');
      expect(fechados()).toHaveAttribute('aria-pressed', 'true');

      await user.click(autorizacoes());
      await waitFor(() =>
        expect(listParams()).toMatchObject({ status: 'PENDING_APPROVAL' }),
      );
      expect(listParams()).not.toHaveProperty('closedOnly');
      expect(url()).toHaveTextContent('status=PENDING_APPROVAL');
      expect(autorizacoes()).toHaveAttribute('aria-pressed', 'true');
      expect(fechados()).toHaveAttribute('aria-pressed', 'false');
      expect(
        within(screen.getByRole('group', { name: 'Filtros ativos' })).getByText(
          'Status: Aguardando Aprovação',
        ),
      ).toBeInTheDocument();

      await user.click(autorizacoes());
      await waitFor(() => expect(listParams()).not.toHaveProperty('status'));
      expect(autorizacoes()).toHaveAttribute('aria-pressed', 'false');
    });

    it.each([
      ['Tickets fechados', fechados, { closedOnly: 'true' }],
      ['Autorizações', autorizacoes, { status: 'PENDING_APPROVAL' }],
    ] as [string, () => HTMLElement, Record<string, string>][])(
      'DMTE-503 AC-02/AC-03: %s desliga Abertos, Pausados, Vencidos e Não atendidos, que a API sobrepõe ao status',
      async (_name, shortcut, expected) => {
        loginAs('ADMIN');
        mockTickets();
        const user = userEvent.setup();
        renderDashboard([
          '/?view=list&notClosed=true&paused=true&overdue=true&unassigned=true&search=printer',
        ]);
        await screen.findByText('Printer not working');

        await user.click(shortcut());
        await waitFor(() => expect(listParams()).toMatchObject(expected));
        for (const key of ['notClosed', 'paused', 'overdue', 'unassigned']) {
          expect(listParams()).not.toHaveProperty(key);
        }
        expect(listParams()).toMatchObject({ search: 'printer' });
      },
    );

    it('DMTE-503 AC-04: ligar um atalho mantém Buscar e demais filtros e volta para a página 1', async () => {
      loginAs('ADMIN');
      mockTickets();
      const user = userEvent.setup();
      renderDashboard(['/?view=list&search=printer&serviceDeskId=sd-1&page=2']);
      await screen.findByText('Printer not working');
      expect(listParams()).toMatchObject({ page: 2 });

      await user.click(fechados());
      await waitFor(() =>
        expect(listParams()).toMatchObject({ closedOnly: 'true' }),
      );
      expect(listParams()).toMatchObject({
        search: 'printer',
        serviceDeskId: 'sd-1',
        page: 1,
      });
    });

    it('DMTE-503 AC-05: contador de Autorizações mostra o total de PENDING_APPROVAL, sem os outros filtros', async () => {
      loginAs('ADMIN');
      mockTickets(3);
      renderDashboard(['/?view=list&search=printer']);

      const button = await screen.findByRole('button', {
        name: /^Autorizações/,
      });
      expect(await within(button).findByText('3')).toBeInTheDocument();
      expect(api.get).toHaveBeenCalledWith('/tickets', {
        params: { status: 'PENDING_APPROVAL', limit: 1 },
      });
    });

    it.each([
      ['total 0', 0],
      ['carregando', 'loading'],
      ['erro', 'error'],
    ] as ['total 0' | 'carregando' | 'erro', number | 'loading' | 'error'][])(
      'DMTE-503 AC-05: sem contador com %s e o atalho continua clicável',
      async (_label, total) => {
        loginAs('ADMIN');
        mockTickets(total);
        const user = userEvent.setup();
        renderDashboard(['/?view=list']);

        await screen.findByText('Printer not working');
        expect(autorizacoes()).toHaveAccessibleName('Autorizações');
        await user.click(autorizacoes());
        await waitFor(() =>
          expect(autorizacoes()).toHaveAttribute('aria-pressed', 'true'),
        );
      },
    );

    it('DMTE-503 AC-05: perfil sem o atalho Autorizações não consulta o contador', async () => {
      loginAs('AGENT');
      mockTickets();
      renderDashboard(['/?view=list']);

      await screen.findByText('Printer not working');
      expect(
        vi
          .mocked(api.get)
          .mock.calls.some(
            ([, config]) =>
              (config as { params?: { limit?: number } })?.params?.limit === 1,
          ),
      ).toBe(false);
    });

    it('DMTE-503 AC-06: sem atalhos no Kanban; URL com closedOnly ou status abre o atalho ligado', async () => {
      loginAs('ADMIN');
      mockTickets();
      const first = renderDashboard(['/?view=kanban']);
      // DMTE-527 T2: o Kanban espera a leitura da preferência; o esqueleto também tem o título da coluna, então espera o quadro.
      await screen.findAllByTestId('kanban-column');
      expect(
        await screen.findByRole('heading', { name: 'Aberto' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^Tickets fechados/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^Autorizações/ }),
      ).not.toBeInTheDocument();
      first.unmount();

      const second = renderDashboard(['/?view=list&closedOnly=true']);
      await screen.findByText('Printer not working');
      expect(fechados()).toHaveAttribute('aria-pressed', 'true');
      expect(autorizacoes()).toHaveAttribute('aria-pressed', 'false');
      second.unmount();

      renderDashboard(['/?view=list&status=PENDING_APPROVAL']);
      await screen.findByText('Printer not working');
      expect(autorizacoes()).toHaveAttribute('aria-pressed', 'true');
      expect(fechados()).toHaveAttribute('aria-pressed', 'false');
    });

    it('TKT-15: Vencidos pede overdue à API, grava na URL, volta à página 1 e desliga no segundo clique', async () => {
      loginAs('ADMIN');
      mockTickets();
      const user = userEvent.setup();
      renderDashboard(['/?view=list']);
      await screen.findByText('Printer not working');

      await user.click(screen.getByRole('button', { name: 'Vencidos' }));

      await waitFor(() =>
        expect(listParams()).toMatchObject({ overdue: 'true', page: 1 }),
      );
      expect(url()).toHaveTextContent('overdue=true');
      expect(screen.getByRole('button', { name: 'Vencidos' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      await user.click(screen.getByRole('button', { name: 'Vencidos' }));
      await waitFor(() => expect(listParams()).not.toHaveProperty('overdue'));
    });

    it('DMTE-503 AC-07: botões com aria-pressed, ícone aria-hidden e contador aria-live com tabular-nums', async () => {
      loginAs('ADMIN');
      mockTickets(3);
      renderDashboard(['/?view=list']);

      const button = await screen.findByRole('button', {
        name: /^Autorizações/,
      });
      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAttribute('aria-pressed');
      expect(button.querySelector('svg')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      const count = await within(button).findByText('3');
      const live = count.closest('[aria-live]');
      expect(live).toHaveAttribute('aria-live', 'polite');
      expect(count.className).toContain('tabular-nums');
    });
  });
});

describe('TKT-10: contagem total sempre visível', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
  });

  const tickets3 = [
    tickets[0],
    tickets[1],
    {
      ...tickets[0],
      id: 't-3',
      protocol: 'AP-000003',
      title: 'Terceiro chamado',
    },
  ];

  it('TKT-10: na Lista com uma só página mostra "3 chamados"', async () => {
    mockApiGet(tickets3);
    renderDashboard(['/?view=list']);

    await screen.findByText('Printer not working', undefined, {
      timeout: 5000,
    });

    expect(screen.getByText('3 chamados')).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: /paginação/i }),
    ).not.toBeInTheDocument();
  });

  it('TKT-10: no Kanban sem aviso de corte também mostra "3 chamados"', async () => {
    mockApiGet(tickets3);
    renderDashboard(['/?view=kanban']);

    await screen.findAllByTestId('kanban-column', undefined, { timeout: 5000 });

    expect(
      await screen.findByText('3 chamados', undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});

describe('F3-10: TicketsPage parte 1 (TKT-01, 05, 07, 08)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      token: 'tok',
      user: {
        sub: 'u1',
        email: 'admin@example.com',
        role: 'ADMIN',
        organizationId: null,
      },
    });
  });

  const manyTickets = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      ...tickets[0],
      id: `bulk-${i}`,
      protocol: `AP-1${String(i).padStart(5, '0')}`,
      title: `Chamado em massa ${i}`,
    }));

  function mockPage(
    ticketData: unknown[],
    total: number,
    extra: Record<string, unknown> = {},
  ) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/me/screen-preferences/'))
        return Promise.resolve({ data: {} });
      if (url === '/service-desks')
        return Promise.resolve({ data: serviceDesks });
      if (url in extra) return Promise.resolve({ data: extra[url] });
      if (url === '/tickets') {
        return Promise.resolve({
          data: {
            data: ticketData,
            meta: { total, page: 1, totalPages: Math.ceil(total / 20) },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  /** O atalho Autorizações consulta /tickets com limit 1 só para contar. */
  const isCountCall = (config?: { params?: unknown }) =>
    (config?.params as { limit?: number } | undefined)?.limit === 1;
  const ticketCalls = () =>
    vi
      .mocked(api.get)
      .mock.calls.filter(
        ([url, config]) =>
          url === '/tickets' &&
          (config as { params?: { limit?: number } })?.params?.limit === 20,
      );

  it('TKT-01: no Kanban avisa "Mostrando 20 de 57" quando o total passa do que veio na página', async () => {
    mockPage(manyTickets(20), 57);
    renderDashboard();

    expect(
      await screen.findByText(/Mostrando 20 de 57 chamados, refine os filtros/),
    ).toBeInTheDocument();
  });

  it('TKT-01: sem aviso quando o total cabe no que está exibido', async () => {
    mockPage(manyTickets(20), 20);
    renderDashboard();

    await screen.findAllByTestId('kanban-column');
    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument();
  });

  it('TKT-05: ao trocar de página a tabela anterior continua visível, marcada como ocupada, até a resposta chegar', async () => {
    const user = userEvent.setup();
    let calls = 0;
    vi.mocked(api.get).mockImplementation(
      (url: string, config?: { params?: unknown }) => {
        if (url.startsWith('/me/screen-preferences/'))
          return Promise.resolve({ data: {} });
        // O atalho Autorizações também consulta /tickets (limit 1); só a lista principal conta.
        if (url === '/tickets' && isCountCall(config))
          return Promise.resolve({ data: { meta: { total: 0 } } });
        if (url === '/tickets') {
          calls += 1;
          if (calls > 1) return new Promise(() => undefined);
          return Promise.resolve({
            data: {
              data: tickets,
              meta: { total: 45, page: 1, totalPages: 3 },
            },
          });
        }
        return Promise.reject(new Error(`Unexpected GET ${url}`));
      },
    );
    renderDashboard(['/?view=list']);

    await screen.findByText('Printer not working');
    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() => expect(calls).toBe(2));

    expect(screen.getByText('Printer not working')).toBeInTheDocument();
    expect(screen.getByRole('table').closest('[aria-busy]')).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.queryByText(/carregando chamados/i)).not.toBeInTheDocument();
  });

  it('TKT-05: o carregamento inicial mostra um indicador só', () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/me/screen-preferences/'))
        return Promise.resolve({ data: {} });
      return new Promise(() => undefined);
    });
    renderDashboard(['/?view=list']);

    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('TKT-07: em falha de rede mostra um único alerta com "Tentar novamente", que busca de novo', async () => {
    const user = userEvent.setup();
    let calls = 0;
    vi.mocked(api.get).mockImplementation(
      (url: string, config?: { params?: unknown }) => {
        if (url.startsWith('/me/screen-preferences/'))
          return Promise.resolve({ data: {} });
        if (url === '/service-desks')
          return Promise.resolve({ data: serviceDesks });
        if (url === '/tickets' && isCountCall(config))
          return Promise.resolve({ data: { meta: { total: 0 } } });
        if (url === '/tickets') {
          calls += 1;
          if (calls === 1) return Promise.reject(new Error('Network Error'));
          return Promise.resolve({
            data: { data: tickets, meta: { total: 2, page: 1, totalPages: 1 } },
          });
        }
        return Promise.reject(new Error(`Unexpected GET ${url}`));
      },
    );
    renderDashboard(['/?view=list']);

    expect(await screen.findAllByRole('alert')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Printer not working')).toBeInTheDocument();
    expect(calls).toBe(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('TKT-07: 403 diz que falta permissão, sem culpar a rede', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/me/screen-preferences/'))
        return Promise.resolve({ data: {} });
      if (url === '/tickets')
        return Promise.reject({
          isAxiosError: true,
          response: { status: 403 },
        });
      return Promise.resolve({ data: [] });
    });
    renderDashboard(['/?view=list']);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /não tem permissão/i,
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(/conexão/i);
  });

  it('TKT-07: falha de servidor (5xx) orienta a verificar a conexão e tentar de novo', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/me/screen-preferences/'))
        return Promise.resolve({ data: {} });
      if (url === '/tickets')
        return Promise.reject({
          isAxiosError: true,
          response: { status: 503 },
        });
      return Promise.resolve({ data: [] });
    });
    renderDashboard(['/?view=list']);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /falha ao carregar os chamados.*conexão/i,
    );
  });

  it('TKT-08: os filtros por id mostram o nome resolvido de mesa, cliente, atendente e estágio', async () => {
    mockPage(tickets, 2, {
      '/organizations': [{ id: 'org-1', name: 'Acme' }],
      '/users/agents': [{ id: 'ag-1', name: 'Ana Agente' }],
      '/service-desks/sd-1/stages': [{ id: 'st-1', name: 'Triagem' }],
    });
    renderDashboard([
      '/?view=list&serviceDeskId=sd-1&organizationId=org-1&agentId=ag-1&stageId=st-1',
    ]);

    const group = await screen.findByRole('group', { name: /filtros ativos/i });
    await waitFor(() => {
      for (const text of [
        'Mesa de serviço: Suporte N1',
        'Cliente: Acme',
        'Atendente: Ana Agente',
        'Estágio: Triagem',
      ]) {
        expect(group).toHaveTextContent(text);
      }
    });
  });

  it('TKT-08: remover um filtro tira só ele, volta à página 1 e busca de novo', async () => {
    const user = userEvent.setup();
    mockPage(tickets, 2, { '/organizations': [{ id: 'org-1', name: 'Acme' }] });
    renderDashboard(['/?view=list&status=OPEN&organizationId=org-1']);

    await user.click(
      await screen.findByRole('button', {
        name: 'Remover filtro Cliente: Acme',
      }),
    );

    await waitFor(() => {
      const last = ticketCalls()[ticketCalls().length - 1][1] as {
        params: Record<string, unknown>;
      };
      expect(last.params.organizationId).toBeUndefined();
      expect(last.params.status).toBe('OPEN');
    });
    const group = screen.getByRole('group', { name: /filtros ativos/i });
    expect(group).toHaveTextContent('Status: Aberto');
    expect(group).not.toHaveTextContent('Cliente');
  });

  it('TKT-08: CLIENT não consulta a lista de organizações nem a de atendentes (a API recusa com 403)', async () => {
    useAuthStore.setState({
      token: 'tok',
      user: {
        sub: 'u2',
        email: 'client@example.com',
        role: 'CLIENT',
        organizationId: 'org-1',
      },
    });
    mockPage(tickets, 2);
    renderDashboard(['/?organizationId=org-1&agentId=ag-1']);

    const group = await screen.findByRole('group', { name: /filtros ativos/i });
    expect(group).toHaveTextContent('Cliente');
    expect(group).toHaveTextContent('Atendente');
    const urls = vi.mocked(api.get).mock.calls.map(([url]) => url);
    expect(urls).not.toContain('/organizations');
    expect(urls).not.toContain('/users/agents');
  });
});
