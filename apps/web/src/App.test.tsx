import {
  act,
  configure,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { api } from './lib/api';
import { useAuthStore } from './stores/authStore';

// Estas telas são carregadas por import dinâmico (lazy); no runner lento do CI o primeiro carregamento
// passa de 1s (padrão do waitFor/findBy) e o teste falhava por tempo, não por asserção (#492). Só o
// prazo de espera sobe (testTimeout do vitest é 15s); nenhuma asserção muda.
configure({ asyncUtilTimeout: 10000 });

vi.mock('./lib/api', () => ({
  api: {
    get: vi.fn(),
  },
}));

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/service-desks') {
        return Promise.resolve({ data: [] });
      }
      if (url === '/tickets') {
        return Promise.resolve({ data: [] });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    useAuthStore.setState({ token: null, user: null });
    window.history.pushState({}, '', '/');
  });

  it('redirects unauthenticated users to the login page', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { name: /entrar/i }),
    ).toBeInTheDocument();
  });

  it('renders the dashboard page for authenticated users', async () => {
    useAuthStore.setState({
      token: 'fake.jwt.token',
      user: { sub: '1', email: 'jane@example.com', role: 'CLIENT' },
    });

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Minhas solicitações' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['AC-01', '/tickets'],
    ['AC-02', '/tickets?mine=true'],
  ])('DMTE-460 %s: renders the tickets list at %s', async (_ac, url) => {
    useAuthStore.setState({
      token: 'fake.jwt.token',
      user: { sub: '1', email: 'jane@example.com', role: 'CLIENT' },
    });
    window.history.pushState({}, '', url);

    render(<App />);

    const heading = await screen.findByRole('heading', {
      name: 'Minhas solicitações',
    });
    expect(heading).toBeInTheDocument();
  });
});

describe('App: rotas /settings/* (F3-22 SET-01)', () => {
  const restrictedCalls = [
    '/users',
    '/technical-groups',
    '/permission-groups',
    '/scheduled-jobs',
  ];

  function mockMe(me: { isAdmin: boolean; permissions: string[] }) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({ data: { id: 'u-1', ...me } });
      if (url === '/service-desks' || url === '/tickets')
        return Promise.resolve({ data: [] });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ['/settings/technical-groups', 'AGENT', ['MANAGE_PERMISSION_GROUPS']],
    ['/settings/technical-groups', 'CLIENT', []],
    ['/settings/permission-groups', 'AGENT', ['MANAGE_USERS']],
    ['/settings/permission-groups', 'CLIENT_MASTER', []],
    [
      '/settings/scheduled-jobs',
      'AGENT',
      ['MANAGE_USERS', 'MANAGE_PERMISSION_GROUPS'],
    ],
    ['/settings/scheduled-jobs', 'CLIENT', []],
  ] as const)(
    '%s para %s com %j mostra "Sem acesso a esta área" e não consulta a página',
    async (url, role, permissions) => {
      useAuthStore.setState({
        token: 'fake.jwt.token',
        user: { sub: 'u-1', email: 'u@example.com', role },
      });
      mockMe({ isAdmin: false, permissions: [...permissions] });
      window.history.pushState({}, '', url);

      render(<App />);

      expect(
        await screen.findByText('Sem acesso a esta área'),
      ).toBeInTheDocument();
      for (const restricted of restrictedCalls) {
        expect(api.get).not.toHaveBeenCalledWith(restricted, expect.anything());
        expect(api.get).not.toHaveBeenCalledWith(restricted);
      }
    },
  );

  it('/settings/users sem MANAGE_USERS mostra "Sem acesso a esta área" e não lista usuários', async () => {
    useAuthStore.setState({
      token: 'fake.jwt.token',
      user: { sub: 'u-1', email: 'u@example.com', role: 'CLIENT' },
    });
    mockMe({ isAdmin: false, permissions: [] });
    window.history.pushState({}, '', '/settings/users');

    render(<App />);

    expect(
      await screen.findByText('Sem acesso a esta área'),
    ).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith('/users', expect.anything());
    expect(api.get).not.toHaveBeenCalledWith('/users');
  });

  it.each([
    ['/settings/technical-groups', 'MANAGE_USERS', '/technical-groups'],
    [
      '/settings/permission-groups',
      'MANAGE_PERMISSION_GROUPS',
      '/permission-groups',
    ],
    ['/settings/scheduled-jobs', 'MANAGE_SCHEDULED_JOBS', '/scheduled-jobs'],
  ] as const)(
    '%s abre para quem tem %s (a página monta e consulta %s)',
    async (url, permission, expectedGet) => {
      useAuthStore.setState({
        token: 'fake.jwt.token',
        user: { sub: 'u-1', email: 'u@example.com', role: 'AGENT' },
      });
      mockMe({ isAdmin: false, permissions: [permission] });
      window.history.pushState({}, '', url);

      render(<App />);

      await waitFor(() => expect(api.get).toHaveBeenCalledWith(expectedGet));
      expect(
        screen.queryByText('Sem acesso a esta área'),
      ).not.toBeInTheDocument();
    },
  );

  it('ADMIN abre /settings/permission-groups sem a chave no grupo', async () => {
    useAuthStore.setState({
      token: 'fake.jwt.token',
      user: { sub: 'a-1', email: 'a@example.com', role: 'ADMIN' },
    });
    mockMe({ isAdmin: true, permissions: [] });
    window.history.pushState({}, '', '/settings/permission-groups');

    render(<App />);

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/permission-groups'),
    );
    expect(
      screen.queryByText('Sem acesso a esta área'),
    ).not.toBeInTheDocument();
  });
});

describe('App: guardas de rota Lote 4b (#555)', () => {
  function mockMe(me: {
    isAdmin: boolean;
    isRbacPermissionOnly?: boolean;
    permissions: string[];
  }) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({
          data: { id: 'u-1', canReleaseWorklogs: false, ...me },
        });
      // /users espera paginação; demais páginas aceitam lista vazia.
      if (url === '/users')
        return Promise.resolve({ data: { data: [], totalCount: 0 } });
      return Promise.resolve({ data: [] });
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      token: 'fake.jwt.token',
      user: { sub: 'u-1', email: 'u@example.com', role: 'AGENT' },
    });
  });

  it.each([
    { mode: 'legado', admin: false, key: true, allow: false },
    { mode: 'legado', admin: false, key: false, allow: false },
    { mode: 'legado', admin: true, key: false, allow: true },
    { mode: 'granular', admin: true, key: false, allow: false },
    { mode: 'granular', admin: false, key: true, allow: true },
    { mode: 'granular', admin: false, key: false, allow: false },
  ])(
    'link direto da auditoria no modo $mode, admin=$admin, permissão=$key',
    async ({ mode, admin, key, allow }) => {
      mockMe({
        isAdmin: admin,
        isRbacPermissionOnly: mode === 'granular',
        permissions: key ? ['VIEW_PASSWORD_VAULT_AUDIT'] : [],
      });
      window.history.pushState({}, '', '/vault/audit');
      render(<App />);
      if (allow) {
        expect(
          await screen.findByRole('form', { name: 'Filtros da auditoria' }),
        ).toBeVisible();
        expect(screen.queryByText('Sem acesso a esta área')).toBeNull();
      } else {
        expect(
          await screen.findByText(
            'Sem acesso a esta área',
            {},
            { timeout: 2000 },
          ),
        ).toBeVisible();
        expect(
          screen.queryByRole('form', { name: 'Filtros da auditoria' }),
        ).toBeNull();
        expect(api.get).not.toHaveBeenCalledWith('/users/agents');
      }
      expect(api.get).not.toHaveBeenCalledWith(
        '/vault/audit',
        expect.anything(),
      );
    },
  );

  it.each([
    ['/vault', 'VIEW_PASSWORD_VAULT'],
    ['/organizations', 'MANAGE_CLIENTS_AND_RESOURCE_GROUPS'],
    ['/settings/users', 'MANAGE_USERS'],
  ] as const)(
    '%s sem %s mostra "Sem acesso a esta área"',
    async (url, _permission) => {
      mockMe({ isAdmin: false, permissions: [] });
      window.history.pushState({}, '', url);
      render(<App />);
      expect(
        await screen.findByText('Sem acesso a esta área'),
      ).toBeInTheDocument();
    },
  );

  it.each([
    ['/vault', 'VIEW_PASSWORD_VAULT'],
    ['/organizations', 'MANAGE_CLIENTS_AND_RESOURCE_GROUPS'],
    ['/settings/users', 'MANAGE_USERS'],
  ] as const)('%s com %s abre sem bloqueio', async (url, permission) => {
    mockMe({ isAdmin: false, permissions: [permission] });
    window.history.pushState({}, '', url);
    render(<App />);
    // O QueryClient do App é singleton — aguarda o refetch carregar a mock atualizada.
    await waitFor(
      () =>
        expect(
          screen.queryByText('Sem acesso a esta área'),
        ).not.toBeInTheDocument(),
      { timeout: 5000 },
    );
  });

  it('/contracts sem nenhuma permissão de contrato mostra "Sem acesso a esta área"', async () => {
    mockMe({ isAdmin: false, permissions: [] });
    window.history.pushState({}, '', '/contracts');
    render(<App />);
    expect(
      await screen.findByText('Sem acesso a esta área'),
    ).toBeInTheDocument();
  });

  it('/contracts com VIEW_CONTRACTS_CLIENT abre sem bloqueio', async () => {
    mockMe({ isAdmin: false, permissions: ['VIEW_CONTRACTS_CLIENT'] });
    window.history.pushState({}, '', '/contracts');
    render(<App />);
    await waitFor(
      () =>
        expect(
          screen.queryByText('Sem acesso a esta área'),
        ).not.toBeInTheDocument(),
      { timeout: 5000 },
    );
  });

  it('/reports sem nenhuma permissão de relatório mostra "Sem acesso a esta área"', async () => {
    mockMe({ isAdmin: false, permissions: [] });
    window.history.pushState({}, '', '/reports');
    render(<App />);
    expect(
      await screen.findByText('Sem acesso a esta área'),
    ).toBeInTheDocument();
  });

  it('/reports com VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT abre sem bloqueio', async () => {
    mockMe({
      isAdmin: false,
      permissions: ['VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT'],
    });
    window.history.pushState({}, '', '/reports');
    render(<App />);
    await waitFor(
      () =>
        expect(
          screen.queryByText('Sem acesso a esta área'),
        ).not.toBeInTheDocument(),
      { timeout: 5000 },
    );
  });
});

it('não reapresenta a contagem da conta anterior durante a troca de sessão', async () => {
  const account = (sub: string) => ({
    token: sub,
    user: { sub, email: sub + '@example.test', role: 'CLIENT' as const },
  });
  window.history.pushState({}, '', '/tickets');
  useAuthStore.setState(account('primeira'));
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url === '/tickets')
      return {
        data: {
          data: [],
          meta: { total: 75, page: 1, totalPages: 4, limit: 20 },
        },
      };
    throw new Error('Sem dados adicionais');
  });
  render(<App />);
  await screen.findByText('75 chamados encontrados');
  vi.mocked(api.get).mockImplementation(() => new Promise(() => {}));
  act(() => useAuthStore.setState(account('segunda')));
  expect(screen.queryByText('75 chamados encontrados')).not.toBeInTheDocument();
});
