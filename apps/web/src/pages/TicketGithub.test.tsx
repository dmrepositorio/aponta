import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketDetailPage } from './TicketDetailPage';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() },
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
  technical = {},
  existing = false,
  fail = false,
  tab = 'github',
}: {
  role?: 'AGENT' | 'CLIENT' | 'CLIENT_MASTER';
  allowed?: boolean;
  enabled?: boolean;
  section?: boolean;
  canManage?: boolean;
  technical?: Record<string, unknown>;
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
    if (path === '/tickets/t1/technical-deliveries')
      return {
        data: {
          canManage,
          canConfigure: true,
          organization: { id: 'o', name: 'Loja', acronym: 'abc' },
          types: [
            {
              id: 'java',
              name: 'Java',
              prefix: 'snk-java',
              aliases: [],
              active: true,
            },
            {
              id: 'old',
              name: 'Legado',
              prefix: 'snk-old',
              aliases: [],
              active: false,
            },
          ],
          deliveries: [],
          ...technical,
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
  await showLinks(user);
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
  await showLinks(user);
  await user.type(await screen.findByLabelText(label), url);
  await user.click(screen.getByRole('button', { name: 'Vincular' }));
  expect(screen.getByRole('alert')).toBeVisible();
  expect(api.post).not.toHaveBeenCalled();
});

it('preserva o campo em caso de falha no envio', async () => {
  const user = await openTicket();
  vi.mocked(api.post).mockRejectedValueOnce(new Error('erro'));
  await showLinks(user);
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
  await showLinks(user);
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

const technicalPath = '/tickets/t1/technical-deliveries';
it('propõe nome pelo tipo e especialidade sem escolher o cliente pelo navegador', async () => {
  const user = await openTicket();
  await user.click(await screen.findByRole('button', { name: 'Nova entrega' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText('snk-java-abc')).toBeVisible();
  expect(dialog.queryByText('Legado')).toBeNull();
  const specialty = dialog.getByLabelText(/Especialidade/);
  await user.type(specialty, 'a b');
  expect(
    dialog.getByRole('button', { name: 'Adicionar entrega' }),
  ).toBeDisabled();
  await user.clear(specialty);
  await user.type(specialty, 'Fiscal');
  expect(dialog.getByText('snk-java-fiscal-abc')).toBeVisible();
  await user.click(dialog.getByRole('button', { name: 'Adicionar entrega' }));
  expect(api.post).toHaveBeenCalledWith(technicalPath, {
    typeId: 'java',
    specialty: 'fiscal',
  });
});

it('exige acrônimo sem bloquear o vínculo manual', async () => {
  const user = await openTicket({
    technical: { organization: { name: 'Loja', acronym: null } },
  });
  expect(await screen.findByText(/Cadastre o acrônimo/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Nova entrega' })).toBeNull();
  await showLinks(user);
  expect(screen.getByLabelText(label)).toBeEnabled();
});

it('lista entregas em modo consulta sem modificar o catálogo', async () => {
  await openTicket({
    canManage: false,
    technical: {
      canConfigure: false,
      deliveries: [
        { id: 'e', typeName: 'Java', repositoryName: 'snk-java-abc' },
      ],
    },
  });
  expect(await screen.findByText('snk-java-abc')).toBeVisible();
  for (const name of [/Nova entrega/, /Gerenciar tipos/, /Remover entrega/])
    expect(screen.queryByRole('button', { name })).toBeNull();
});

it('administra novos prefixos e aliases, sem envio ao GitHub', async () => {
  const user = await openTicket();
  await user.click(
    await screen.findByRole('button', { name: 'Gerenciar tipos' }),
  );
  await user.click(await screen.findByRole('button', { name: 'Novo tipo' }));
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByLabelText(/Nome do tipo/), 'Portal');
  await user.type(dialog.getByLabelText(/^Prefixo principal/), 'snk-portal');
  await user.type(
    dialog.getByLabelText(/Prefixos alternativos/),
    'snk-site, snk-web',
  );
  await user.click(dialog.getByRole('button', { name: 'Salvar tipo' }));
  expect(api.post).toHaveBeenCalledWith('/development-types', {
    name: 'Portal',
    prefix: 'snk-portal',
    aliases: ['snk-site', 'snk-web'],
    active: true,
  });
});
it('só remove a entrega após confirmar e mantém o vínculo de issue', async () => {
  const user = await openTicket({
    existing: true,
    technical: {
      deliveries: [
        { id: 'e', typeName: 'Java', repositoryName: 'snk-java-abc' },
      ],
    },
  });
  await user.click(
    await screen.findByRole('button', { name: /Remover entrega snk-java-abc/ }),
  );
  expect(api.delete).not.toHaveBeenCalled();
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover' }),
  );
  expect(api.delete).toHaveBeenCalledWith(technicalPath + '/e');
  await showLinks(user);
  expect(
    screen.getByRole('link', { name: /Pull request #1014/ }),
  ).toBeVisible();
});

async function showLinks(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole('button', { name: /^Issues e PRs/ }),
  );
}

it('separa as entregas dos vínculos do chamado e preserva a URL ao alternar', async () => {
  const user = await openTicket({
    existing: true,
    technical: {
      deliveries: [
        { id: 'd', typeName: 'Java', repositoryName: 'snk-java-abc' },
      ],
    },
  });
  const deliveries = await screen.findByRole('button', {
    name: 'Entregas (1)',
  });
  expect(deliveries).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('snk-java-abc')).toBeVisible();
  expect(screen.queryByLabelText(label)).toBeNull();
  expect(screen.queryByRole('link', { name: /Pull request #1014/ })).toBeNull();
  const links = screen.getByRole('button', { name: 'Issues e PRs (1)' });
  links.focus();
  await user.keyboard('{Enter}');
  expect(links).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('button', { name: 'Nova entrega' })).toBeNull();
  expect(
    screen.getByRole('link', { name: /Pull request #1014/ }),
  ).toBeVisible();
  await user.type(screen.getByLabelText(label), 'https://github.com/');
  await user.click(deliveries);
  expect(screen.queryByLabelText(label)).toBeNull();
  await showLinks(user);
  expect(screen.getByLabelText(label)).toHaveValue('https://github.com/');
  expect(api.post).not.toHaveBeenCalled();
});

it('mostra o template e permite removê-lo sem aceitar outra organização', async () => {
  const user = await openTicket({
    technical: {
      types: [
        {
          id: 'java',
          name: 'Java',
          prefix: 'snk-java',
          active: true,
          aliases: [],
          templateRepository: 'template-snk-java',
        },
      ],
    },
  });
  await user.click(
    await screen.findByRole('button', { name: 'Gerenciar tipos' }),
  );
  expect(await screen.findByText(/template-snk-java/)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Editar Java' }));
  const field = screen.getByLabelText(/Repositório modelo/);
  expect(field).toHaveValue('template-snk-java');
  await user.type(field, '/outro');
  const save = screen.getByRole('button', { name: 'Salvar tipo' });
  expect(save).toBeDisabled();
  await user.clear(field);
  await user.click(save);
  expect(api.patch).toHaveBeenCalledWith(
    '/development-types/java',
    expect.objectContaining({ templateRepository: null }),
  );
});

it('recupera a tentativa pendente do autor ao abrir a aba GitHub sem solicitar outra criação', async () => {
  const owner = 'dmrepositorio';
  const name = 'snk-java-abc';
  const confirmationId = 'pending-id';
  vi.mocked(api.post)
    .mockResolvedValueOnce({
      data: {
        owner,
        repositories: [],
        repository: null,
        creation: 'pending',
        confirmationId,
      },
    })
    .mockResolvedValueOnce({ data: { owner, repository: name }, status: 200 });
  const user = await openTicket({
    technical: {
      destinationsEnabled: true,
      canConfigure: false,
      deliveries: [{ id: 'd', typeName: 'Java', repositoryName: name }],
    },
  });
  const resume = await screen.findByRole('button', { name: 'Retomar vínculo' });
  expect(
    screen.queryByRole('button', { name: 'Criar repositório' }),
  ).toBeNull();
  await user.click(resume);
  expect(
    await screen.findByRole('link', { name: owner + '/' + name }),
  ).toBeVisible();
  expect(api.post).toHaveBeenLastCalledWith(
    technicalPath + '/d/repository/confirm',
    { confirmationId },
    { timeout: 60000 },
  );
  expect(api.post).toHaveBeenCalledTimes(2);
});

it('orienta concluir o vínculo antes de remover a entrega pendente', async () => {
  const user = await openTicket({
    existing: true,
    technical: {
      deliveries: [
        { id: 'e', typeName: 'Java', repositoryName: 'snk-java-abc' },
      ],
    },
  });
  vi.mocked(api.delete).mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 409 },
  });
  await user.click(
    await screen.findByRole('button', { name: /Remover entrega snk-java-abc/ }),
  );
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover' }),
  );
  expect(
    await screen.findByText(/Conclua o vínculo do repositório/),
  ).toBeVisible();
});
