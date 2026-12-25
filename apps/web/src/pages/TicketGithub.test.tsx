import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketDetailPage } from './TicketDetailPage';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));
const endpoint = '/tickets/t1/github-links';
const repository = 'dmrepositorio/aponta';
const pr = { id: 'l1', repository, kind: 'PULL_REQUEST', number: 1014 };
const address = 'https://github.com/' + repository + '/pull/1014';
const label = 'URL da issue ou pull request';

async function openTicket({
  role = 'AGENT',
  allowed = true,
  enabled = true,
  section = true,
  canManage = true,
  canCreate = false,
  existing = false,
  fail = false,
  tab = 'github',
}: {
  role?: 'AGENT' | 'CLIENT' | 'CLIENT_MASTER';
  allowed?: boolean;
  enabled?: boolean;
  section?: boolean;
  canManage?: boolean;
  canCreate?: boolean;
  existing?: boolean;
  fail?: boolean;
  tab?: string;
} = {}) {
  vi.clearAllMocks();
  useAuthStore.setState({
    token: 'demo',
    user: { role, sub: 'u', email: 'user@example.org' },
  });
  let linked = existing;
  vi.mocked(api.post).mockImplementation(async () => {
    linked = true;
    return { data: pr };
  });
  vi.mocked(api.delete).mockImplementation(async () => {
    linked = false;
    return { data: {} };
  });
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/feature-flags')
      return { data: { 'github-chamado': enabled } };
    if (path === '/auth/me')
      return {
        data: { permissions: allowed ? ['MANAGE_JIRA_GITHUB_ISSUES'] : [] },
      };
    if (path === '/tickets/t1')
      return {
        data: {
          id: 't1',
          protocol: 'AP-1',
          title: 'Rede',
          description: 'Teste',
          priority: 'HIGH',
          status: 'OPEN',
          serviceDeskId: 's1',
          serviceDesk: {
            ticketSections: [
              { key: 'GENERAL_INFO', enabled: true },
              { key: 'GITHUB', enabled: section },
            ],
          },
        },
      };
    if (path === endpoint) {
      if (fail) {
        fail = false;
        throw new Error('indisponível');
      }
      return {
        data: {
          canManage,
          canCreate,
          repositories: [repository],
          links: linked ? [pr] : [],
        },
      };
    }
    return { data: [] };
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={['/tickets/t1?tab=' + tab]}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'Rede' });
  return userEvent.setup();
}

it('carrega ao abrir, salva a referência sem parâmetros e confirma antes de desvincular', async () => {
  const user = await openTicket({ tab: 'geral' });
  expect(api.get).not.toHaveBeenCalledWith(endpoint);
  await user.click(await screen.findByRole('tab', { name: 'GitHub' }));
  const input = await screen.findByLabelText(label);
  await user.type(input, address + '?foo=1#discussion');
  await user.click(screen.getByRole('button', { name: 'Vincular' }));
  expect(api.post).toHaveBeenCalledWith(endpoint, { url: address });
  const link = await screen.findByRole('link', { name: /Pull request #1014/i });
  expect(link).toHaveAttribute('href', address);
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(link).toHaveAttribute('target', '_blank');
  const remove = screen.getByRole('button', {
    name: /Desvincular pull request #1014/i,
  });
  await user.click(remove);
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Cancelar',
    }),
  );
  expect(api.delete).not.toHaveBeenCalled();
  await user.click(remove);
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Desvincular',
    }),
  );
  expect(api.delete).toHaveBeenCalledWith(endpoint + '/l1');
  expect(await screen.findByText(/Nenhum vínculo/)).toBeVisible();
});

it.each([
  'https://github.com.evil.invalid/dmrepositorio/aponta/issues/1',
  'https://github.com/outra/repo/issues/1',
  'https://github.com/dmrepositorio/aponta/issues/0',
])('recusa %s antes de transmitir', async (url) => {
  const user = await openTicket();
  await user.type(await screen.findByLabelText(label), url);
  await user.click(screen.getByRole('button', { name: 'Vincular' }));
  expect(screen.getByRole('alert')).toBeVisible();
  expect(api.post).not.toHaveBeenCalled();
});

it('preserva o campo em caso de falha no envio', async () => {
  const user = await openTicket();
  vi.mocked(api.post).mockRejectedValueOnce(new Error('erro'));
  const input = await screen.findByLabelText(label);
  await user.type(input, address);
  await user.click(screen.getByRole('button', { name: 'Vincular' }));
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(input).toHaveValue(address);
});

it('recupera consulta e respeita a mesa em modo leitura', async () => {
  const user = await openTicket({
    fail: true,
    existing: true,
    canManage: false,
  });
  await user.click(
    await screen.findByRole('button', { name: 'Tentar novamente' }),
  );
  expect(
    await screen.findByRole('link', { name: /Pull request #1014/i }),
  ).toBeVisible();
  expect(screen.queryByLabelText(label)).toBeNull();
  expect(screen.queryByRole('button', { name: /Desvincular/i })).toBeNull();
});
it.each([
  { allowed: false },
  { enabled: false },
  { section: false },
  { role: 'CLIENT' as const },
  { role: 'CLIENT_MASTER' as const },
])('bloqueia o link direto %j', async (options) => {
  await openTicket(options);
  expect(screen.queryByRole('tab', { name: 'GitHub' })).toBeNull();
  expect(api.get).not.toHaveBeenCalledWith(endpoint);
});

const action = (name: string) => screen.getByRole('button', { name });
async function reviewIssue() {
  const user = await openTicket({ canCreate: true });
  await screen.findByLabelText(label);
  await user.click(action('Criar issue'));
  const title = await screen.findByLabelText(/Título da issue/);
  const body = screen.getByLabelText(/Descrição da issue/);
  expect(title).toHaveValue('');
  expect(body).toHaveValue('');
  expect(action('Revisar')).toBeDisabled();
  await user.type(title, 'Teste manual');
  await user.type(body, 'Um detalhe');
  await user.click(action('Revisar'));
  expect(screen.getByText('Teste manual')).toBeVisible();
  expect(screen.getByText('Um detalhe')).toBeVisible();
  expect(
    within(screen.getByRole('dialog')).getByText(repository),
  ).toBeVisible();
  expect(screen.getByText(/público/)).toBeVisible();
  expect(action('Publicar no GitHub')).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: /Revisei/ }));
  expect(api.post).not.toHaveBeenCalled();
  return user;
}

it.each([{ canCreate: false }, { canCreate: true, canManage: false }])(
  'omite publicação sem acesso %j',
  async (options) => {
    await openTicket(options);
    await screen.findByText(/Nenhum vínculo/);
    expect(screen.queryByRole('button', { name: 'Criar issue' })).toBeNull();
  },
);

it('editar exige nova revisão e cancelar não publica', async () => {
  const user = await reviewIssue();
  await user.click(action('Editar'));
  expect(
    screen.queryByRole('button', { name: 'Publicar no GitHub' }),
  ).toBeNull();
  await user.type(screen.getByLabelText(/Título da issue/), ' novo');
  await user.click(action('Revisar'));
  expect(screen.getByText('Teste manual novo')).toBeVisible();
  expect(action('Publicar no GitHub')).toBeDisabled();
  await user.click(action('Cancelar'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
});

it('envia apenas a revisão confirmada uma vez e atualiza os vínculos', async () => {
  const user = await reviewIssue();
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { number: 123, linked: true },
  });
  const before = vi
    .mocked(api.get)
    .mock.calls.filter(([path]) => path === endpoint).length;
  await user.dblClick(action('Publicar no GitHub'));
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith('/tickets/t1/github-issues', {
    repository,
    title: 'Teste manual',
    body: 'Um detalhe',
    confirmed: true,
    requestId: expect.stringMatching(/^[a-f0-9-]{36}$/),
  });
  expect(
    await screen.findByText(/Issue #123 criada e vinculada/),
  ).toBeVisible();
  expect(
    vi.mocked(api.get).mock.calls.filter(([path]) => path === endpoint).length,
  ).toBeGreaterThan(before);
});

it('preserva o link para associar manualmente sem oferecer republicação', async () => {
  const user = await reviewIssue();
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { number: 321, linked: false },
  });
  await user.click(action('Publicar no GitHub'));
  expect(
    await screen.findByRole('link', { name: /Issue #321/i }),
  ).toHaveAttribute('href', 'https://github.com/' + repository + '/issues/321');
  expect(
    screen.queryByRole('button', { name: 'Publicar no GitHub' }),
  ).toBeNull();
  expect(screen.getByText(/manualmente/)).toBeVisible();
});

it.each([409, 504, 502, 503, 500, undefined])(
  'resultado incerto %s bloqueia reenvio',
  async (status) => {
    const user = await reviewIssue();
    vi.mocked(api.post).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status },
    });
    await user.click(action('Publicar no GitHub'));
    expect(await screen.findByText(/Confira o GitHub/)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Publicar no GitHub' }),
    ).toBeNull();
    expect(api.post).toHaveBeenCalledTimes(1);
  },
);

it('rejeição confirmada mantém o texto editável', async () => {
  const user = await reviewIssue();
  vi.mocked(api.post).mockRejectedValueOnce({
    isAxiosError: true,
    response: {
      status: 502,
      data: { message: 'O GitHub recusou a publicação.' },
    },
  });
  await user.click(action('Publicar no GitHub'));
  expect(await screen.findByText(/GitHub recusou/)).toBeVisible();
  expect(screen.getByLabelText(/Título da issue/)).toHaveValue('Teste manual');
});
