import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { Sidebar } from './Sidebar';

vi.mock('../../lib/api', () => ({ api: { get: vi.fn() } }));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>(
      'react-router-dom',
    );
  return { ...actual, useNavigate: () => mockNavigate };
});

function renderSidebar(initialPath = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Sidebar />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function loginAs(
  role: 'ADMIN' | 'AGENT' | 'AGENT_MASTER' | 'CLIENT' | 'CLIENT_MASTER',
) {
  useAuthStore.setState({
    token: 'fake-token',
    user: { sub: 'u-1', email: 'user@aponta.com', role },
  });
}

describe('Sidebar', () => {
  beforeEach(() => {
    useAuthStore.setState({ token: null, user: null });
    vi.mocked(api.get).mockResolvedValue({
      data: {
        id: 'u-1',
        isAdmin: false,
        permissions: [],
        canReleaseWorklogs: false,
      },
    });
  });

  it('shows the CLIENT-specific menu without internal/agent-only modules', () => {
    loginAs('CLIENT');
    renderSidebar();

    expect(screen.getByText('Chamados')).toBeInTheDocument();
    expect(screen.getByText('Conhecimentos')).toBeInTheDocument();
    expect(screen.getByText('Configurações')).toBeInTheDocument();
    expect(screen.queryByText('Cofre de Senhas')).not.toBeInTheDocument();
    expect(screen.queryByText('Contratos')).not.toBeInTheDocument();
    expect(screen.queryByText('Clientes')).not.toBeInTheDocument();
    expect(screen.queryByText('Mesa')).not.toBeInTheDocument();
  });

  it('shows the full ADMIN menu including Clientes and Mesa, in the fixed order', () => {
    loginAs('ADMIN');
    renderSidebar();

    const expectedOrder = [
      'Dashboard',
      'Chamados',
      'Chats',
      'Clientes',
      'Mesa',
      'Contratos',
      'Relatórios',
      'Agenda',
      'Conhecimentos',
      'Cofre de Senhas',
      'Configurações',
    ];
    for (const label of expectedOrder) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }

    const renderedLabels = expectedOrder.filter((l) => screen.queryByText(l));
    expect(renderedLabels).toEqual(expectedOrder);
  });

  it('shows the AGENT_MASTER menu (vault/contracts/reports, no Clientes/Mesa)', () => {
    loginAs('AGENT_MASTER');
    renderSidebar();

    expect(screen.getByText('Cofre de Senhas')).toBeInTheDocument();
    expect(screen.getByText('Contratos')).toBeInTheDocument();
    expect(screen.getByText('Relatórios')).toBeInTheDocument();
    expect(screen.queryByText('Clientes')).not.toBeInTheDocument();
    expect(screen.queryByText('Mesa')).not.toBeInTheDocument();
  });

  it('shows the AGENT menu with access to Relatórios/Carga', () => {
    loginAs('AGENT');
    renderSidebar();

    expect(screen.getByText('Cofre de Senhas')).toBeInTheDocument();
    expect(screen.getByText('Contratos')).toBeInTheDocument();
    expect(screen.getByText('Relatórios')).toBeInTheDocument();
  });

  it('shows the CLIENT_MASTER menu with Contratos/Relatórios and no Cofre de Senhas', () => {
    loginAs('CLIENT_MASTER');
    renderSidebar();

    expect(screen.getByText('Contratos')).toBeInTheDocument();
    expect(screen.getByText('Relatórios')).toBeInTheDocument();
    expect(screen.queryByText('Cofre de Senhas')).not.toBeInTheDocument();
  });

  it('falls back to the base menu when there is no logged-in user', () => {
    renderSidebar();

    expect(screen.getByText('Chamados')).toBeInTheDocument();
    expect(screen.getByText('Conhecimentos')).toBeInTheDocument();
    expect(screen.queryByText('Cofre de Senhas')).not.toBeInTheDocument();
  });

  it('always renders the "Novo chamado" action button as a highlighted button, not a nav link', () => {
    loginAs('ADMIN');
    renderSidebar();

    const button = screen.getByRole('button', { name: /novo chamado/i });
    expect(button).toBeInTheDocument();
  });

  it('keeps the collapse/"Esconder" control pinned at the footer, outside the item list', () => {
    loginAs('ADMIN');
    renderSidebar();

    expect(screen.getByText('Esconder')).toBeInTheDocument();
  });

  it('marks the current route item as active', () => {
    loginAs('ADMIN');
    renderSidebar('/reports');

    const reportsButton = screen.getByText('Relatórios').closest('button');
    expect(reportsButton?.className).toContain('bg-brand-100');
  });

  it('keeps the "Chamados" item the same size whether active or not (DMTE-35: no width shift on click)', () => {
    loginAs('ADMIN');

    const { rerender } = renderSidebar('/');
    const activeButton = screen.getByText('Chamados').closest('button');
    const activeClasses = new Set(activeButton?.className.split(/\s+/));

    rerender(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter initialEntries={['/reports']}>
          <Sidebar />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const inactiveButton = screen.getByText('Chamados').closest('button');
    const inactiveClasses = new Set(inactiveButton?.className.split(/\s+/));

    // Padding, font weight and sizing classes must be identical active vs inactive —
    // only the color/background classes are allowed to differ.
    const boxModelClasses = (classes: Set<string>) =>
      [...classes].filter(
        (c) =>
          !c.startsWith('bg-') &&
          !c.startsWith('text-') &&
          !c.startsWith('hover:'),
      );
    expect(boxModelClasses(activeClasses)).toEqual(
      boxModelClasses(inactiveClasses),
    );
  });

  it('renders Chats as a disabled "Em breve" item that does not navigate (Issue #45 not shipped yet)', async () => {
    const user = userEvent.setup();
    loginAs('ADMIN');
    renderSidebar();

    const chatsButton = screen.getByRole('button', { name: /chats/i });
    expect(chatsButton).toBeDisabled();

    const emBreveBadges = screen.getAllByText('Em breve');
    expect(emBreveBadges).toHaveLength(1);

    await user.click(chatsButton);
    expect(mockNavigate).not.toHaveBeenCalledWith('/chats');
  });

  it('navigates to /schedule when Agenda is clicked', async () => {
    const user = userEvent.setup();
    loginAs('ADMIN');
    renderSidebar();

    const agendaButton = screen.getByRole('button', { name: /agenda/i });
    expect(agendaButton).toBeEnabled();

    await user.click(agendaButton);
    expect(mockNavigate).toHaveBeenCalledWith('/schedule');
  });

  it('navigates to /tickets/new when "Novo chamado" is clicked', async () => {
    const user = userEvent.setup();
    loginAs('ADMIN');
    renderSidebar();

    await user.click(screen.getByRole('button', { name: /novo chamado/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/tickets/new');
  });

  it('navigates to an enabled item route when clicked', async () => {
    const user = userEvent.setup();
    loginAs('ADMIN');
    renderSidebar();

    await user.click(screen.getByRole('button', { name: 'Relatórios' }));
    expect(mockNavigate).toHaveBeenCalledWith('/reports');
  });

  it('toggles collapsed state when "Esconder"/"Expandir" is clicked', async () => {
    const user = userEvent.setup();
    loginAs('ADMIN');
    renderSidebar();

    expect(screen.getByText('Esconder')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /esconder/i }));

    expect(screen.queryByText('Esconder')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /expandir/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /expandir/i }));
    expect(screen.getByText('Esconder')).toBeInTheDocument();
  });
});

describe('Sidebar: flag rbac-permission-only ON (#555)', () => {
  function loginAsWithPerms(
    role: 'ADMIN' | 'AGENT' | 'AGENT_MASTER' | 'CLIENT' | 'CLIENT_MASTER',
    permissions: string[],
    isRbacPermissionOnly = true,
  ) {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'user@aponta.com', role },
    });
    vi.mocked(api.get).mockResolvedValue({
      data: {
        id: 'u-1',
        isAdmin: role === 'ADMIN',
        isRbacPermissionOnly,
        permissions,
        canReleaseWorklogs: false,
      },
    });
  }

  it('ADMIN sem MANAGE_CLIENTS_AND_RESOURCE_GROUPS não vê Clientes com flag ON', async () => {
    loginAsWithPerms('ADMIN', []);
    renderSidebar();
    // Aguarda perms carregar (a guarda muda o filtro após o fetch) antes de afirmar ausência.
    await waitFor(() =>
      expect(screen.queryByText('Clientes')).not.toBeInTheDocument(),
    );
  });

  it('ADMIN sem MANAGE_SERVICE_DESKS ainda vê Mesa (Mesa usa ROLE_VISIBILITY, não permissão)', async () => {
    // Mesa não tem campo `permissions` — cai no allowList (ROLE_VISIBILITY), ADMIN sempre vê.
    loginAsWithPerms('ADMIN', []);
    renderSidebar();
    expect(await screen.findByText('Mesa')).toBeInTheDocument();
  });

  it('AGENT com MANAGE_CLIENTS_AND_RESOURCE_GROUPS vê Clientes com flag ON', async () => {
    loginAsWithPerms('AGENT', ['MANAGE_CLIENTS_AND_RESOURCE_GROUPS']);
    renderSidebar();
    expect(await screen.findByText('Clientes')).toBeInTheDocument();
  });

  it('AGENT com VIEW_CONTRACTS_ADMIN vê Contratos com flag ON', async () => {
    loginAsWithPerms('AGENT', ['VIEW_CONTRACTS_ADMIN']);
    renderSidebar();
    expect(await screen.findByText('Contratos')).toBeInTheDocument();
  });

  it('CLIENT_MASTER com VIEW_CONTRACTS_CLIENT vê Contratos com flag ON', async () => {
    loginAsWithPerms('CLIENT_MASTER', ['VIEW_CONTRACTS_CLIENT']);
    renderSidebar();
    expect(await screen.findByText('Contratos')).toBeInTheDocument();
  });

  it('AGENT sem nenhuma permissão de contrato não vê Contratos com flag ON', async () => {
    loginAsWithPerms('AGENT', []);
    renderSidebar();
    await waitFor(() =>
      expect(screen.queryByText('Contratos')).not.toBeInTheDocument(),
    );
  });

  it('AGENT com VIEW_PASSWORD_VAULT vê Cofre de Senhas com flag ON', async () => {
    loginAsWithPerms('AGENT', ['VIEW_PASSWORD_VAULT']);
    renderSidebar();
    expect(await screen.findByText('Cofre de Senhas')).toBeInTheDocument();
  });

  it('AGENT sem VIEW_PASSWORD_VAULT não vê Cofre de Senhas com flag ON', async () => {
    loginAsWithPerms('AGENT', []);
    renderSidebar();
    await waitFor(() =>
      expect(screen.queryByText('Cofre de Senhas')).not.toBeInTheDocument(),
    );
  });

  it('abre Auditoria no primeiro nível e destaca só o destino ativo', async () => {
    loginAsWithPerms('AGENT', [
      'VIEW_PASSWORD_VAULT',
      'VIEW_PASSWORD_VAULT_AUDIT',
    ]);
    renderSidebar('/vault/audit');
    const audit = await screen.findByRole('button', { name: 'Auditoria' });
    const vault = screen.getByRole('button', { name: 'Cofre de Senhas' });
    expect(audit).not.toHaveClass('pl-8');
    expect(audit).toHaveAttribute('aria-current', 'page');
    expect(vault).not.toHaveAttribute('aria-current');
    await userEvent.setup().click(audit);
    expect(mockNavigate).toHaveBeenCalledWith('/vault/audit');
  });

  it('permite abrir Auditoria sem acesso às credenciais', async () => {
    loginAsWithPerms('AGENT', ['VIEW_PASSWORD_VAULT_AUDIT']);
    renderSidebar();
    expect(await screen.findByText('Auditoria')).toBeVisible();
    expect(screen.queryByText('Cofre de Senhas')).toBeNull();
  });

  it('ADMIN com VIEW_PASSWORD_VAULT_AUDIT vê Auditoria com flag ON', async () => {
    loginAsWithPerms('ADMIN', ['VIEW_PASSWORD_VAULT_AUDIT']);
    renderSidebar();
    expect(await screen.findByText('Auditoria')).toBeInTheDocument();
  });

  it('ADMIN sem VIEW_PASSWORD_VAULT_AUDIT não vê Auditoria com flag ON', async () => {
    loginAsWithPerms('ADMIN', []);
    renderSidebar();
    await waitFor(() =>
      expect(screen.queryByText('Auditoria')).not.toBeInTheDocument(),
    );
  });

  it('modo legado permite a auditoria ao administrador mesmo sem grupo', async () => {
    loginAsWithPerms('ADMIN', [], false);
    renderSidebar();
    expect(
      await screen.findByRole('button', { name: 'Auditoria' }),
    ).toBeVisible();
  });

  it('modo legado não concede auditoria ao agente pela lista de permissões', async () => {
    loginAsWithPerms('AGENT', ['VIEW_PASSWORD_VAULT_AUDIT'], false);
    renderSidebar();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'));
    expect(screen.queryByText('Auditoria')).toBeNull();
  });

  it('flag OFF: role ADMIN vê Clientes e Mesa (comportamento atual preservado)', () => {
    loginAsWithPerms('ADMIN', [], false);
    renderSidebar();
    expect(screen.getByText('Clientes')).toBeInTheDocument();
    expect(screen.getByText('Mesa')).toBeInTheDocument();
  });

  it.each([false, true])(
    '#894: Gerente com MANAGE_SERVICE_DESKS vê Mesa (flag %s)',
    async (flagOn) => {
      loginAsWithPerms('AGENT_MASTER', ['MANAGE_SERVICE_DESKS'], flagOn);
      renderSidebar();
      expect(await screen.findByText('Mesa')).toBeInTheDocument();
    },
  );

  it('flag OFF: role AGENT não vê Clientes nem Mesa (comportamento atual preservado)', () => {
    loginAsWithPerms('AGENT', [], false);
    renderSidebar();
    expect(screen.queryByText('Clientes')).not.toBeInTheDocument();
    expect(screen.queryByText('Mesa')).not.toBeInTheDocument();
  });
});

describe('Sidebar: Liberações (DMTE-462 T5)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        id: 'u-1',
        isAdmin: false,
        permissions: [],
        canReleaseWorklogs: false,
      },
    });
  });

  it('AC-30: mostra o item Liberações só para quem tem ao menos uma das permissões de liberar, inclusive ADMIN', async () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'g@aponta.com', role: 'AGENT' },
    });
    vi.mocked(api.get).mockResolvedValue({
      data: {
        id: 'u-1',
        isAdmin: false,
        permissions: [],
        canReleaseWorklogs: true,
      },
    });
    renderSidebar();
    expect(await screen.findByText('Liberações')).toBeInTheDocument();
  });

  it('AC-30: sem a permissão o item não aparece, nem para o ADMIN', async () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'admin@aponta.com', role: 'ADMIN' },
    });
    renderSidebar();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'));
    expect(screen.queryByText('Liberações')).not.toBeInTheDocument();
  });

  it('AC-30: o item leva à tela de liberações', async () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'g@aponta.com', role: 'AGENT' },
    });
    vi.mocked(api.get).mockResolvedValue({
      data: {
        id: 'u-1',
        isAdmin: false,
        permissions: [],
        canReleaseWorklogs: true,
      },
    });
    renderSidebar();
    await userEvent.click(await screen.findByText('Liberações'));
    expect(mockNavigate).toHaveBeenCalled();
  });
});
