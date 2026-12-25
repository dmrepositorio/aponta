import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { TechnicalDeliveries, useDeliveryList } from './TechnicalDeliveries';

vi.mock('../../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
const path = '/tickets/t1/technical-deliveries/d1/destination';
const repo = 'snk-java-abc';
const other = 'snk-java-fiscal-abc';
const owner = 'dm';
const projects = [
  { number: 8, title: 'Fiscal' },
  { number: 9, title: 'Vendas' },
];
const single = {
  owner,
  repositories: [repo],
  repository: repo,
  projects: [projects[0]],
  projectNumber: 8,
};
const saved = {
  owner,
  repository: repo,
  projectTitle: 'Fiscal',
  projectNumber: 8,
};

function Deliveries() {
  const query = useDeliveryList('t1', 'u1');
  return <TechnicalDeliveries ticketId="t1" userId="u1" query={query} />;
}
function mount({
  enabled = true,
  manage = true,
  destination = null as typeof saved | null,
} = {}) {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      canManage: manage,
      canConfigure: false,
      destinationsEnabled: enabled,
      organization: { id: 'org', name: 'Loja', acronym: 'abc' },
      types: [{ id: 'java', name: 'Java', active: true }],
      deliveries: [
        { id: 'd1', typeName: 'Java', repositoryName: repo, destination },
      ],
    },
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Deliveries />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
const post = vi.mocked(api.post);
it('resolve o único par automaticamente sem transmitir dados do cliente', async () => {
  post.mockReset().mockResolvedValue({ data: single });
  mount();
  const link = await screen.findByRole('link', { name: /Fiscal/ });
  expect(link).toHaveAttribute('href', 'https://github.com/orgs/dm/projects/8');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith(path, {});
  expect(screen.queryByRole('combobox')).toBeNull();
});

it('busca por especialidade e projeto e envia só as escolhas necessárias', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({
      data: {
        owner,
        repositories: [repo, other],
        repository: null,
        projects: [],
        projectNumber: null,
      },
    })
    .mockResolvedValueOnce({
      data: {
        owner,
        repositories: [repo, other],
        repository: other,
        projects,
        projectNumber: null,
      },
    })
    .mockResolvedValueOnce({
      data: {
        owner,
        repositories: [repo, other],
        repository: other,
        projects,
        projectNumber: 9,
      },
    });
  const user = mount();
  await user.type(
    await screen.findByRole('combobox', { name: 'Repositório' }),
    'fiscal',
  );
  await user.click(screen.getByRole('option', { name: /snk-java-fiscal/ }));
  expect(post).toHaveBeenNthCalledWith(2, path, { repository: other });
  await user.type(
    await screen.findByRole('combobox', { name: 'Projeto' }),
    'venda',
  );
  await user.click(screen.getByRole('option', { name: /Vendas/ }));
  expect(post).toHaveBeenNthCalledWith(3, path, {
    repository: other,
    projectNumber: 9,
  });
  expect(await screen.findByRole('link', { name: /Vendas/ })).toHaveAttribute(
    'href',
    'https://github.com/orgs/dm/projects/9',
  );
});

it('não confunde falha com ausência e oferece criação privada só após consulta válida', async () => {
  post
    .mockReset()
    .mockRejectedValueOnce(new Error('indisponível'))
    .mockResolvedValueOnce({
      data: {
        owner,
        repositories: [],
        repository: null,
        projects: [],
        projectNumber: null,
      },
    });
  const user = mount();
  const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
  expect(screen.queryByRole('link')).toBeNull();
  await user.click(retry);
  const link = await screen.findByRole('link', { name: /Criar repositório/ });
  const url = new URL(link.getAttribute('href')!);
  expect(url.origin + url.pathname).toBe('https://github.com/new');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    owner,
    name: repo,
    visibility: 'private',
  });
  expect(post).toHaveBeenCalledTimes(2);
});

it('sem projetos permite associar no GitHub e consultar novamente', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({
      data: { ...single, projects: [], projectNumber: null },
    })
    .mockResolvedValueOnce({ data: single });
  const user = mount();
  expect(
    await screen.findByRole('link', { name: /Associar ou criar projeto/ }),
  ).toHaveAttribute('href', 'https://github.com/dm/snk-java-abc/projects');
  await user.click(screen.getByRole('button', { name: 'Consultar novamente' }));
  expect(await screen.findByRole('link', { name: /Fiscal/ })).toBeVisible();
});

it.each([{ enabled: false }, { manage: false }])(
  'não consulta sem gestão ou flag %j',
  async (config) => {
    post.mockReset();
    mount(config);
    expect(await screen.findByText(repo)).toBeVisible();
    expect(post).not.toHaveBeenCalled();
  },
);
it('reutiliza a associação salva e permite escolher outro projeto', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({ data: { ...single, projects } })
    .mockResolvedValueOnce({ data: { ...single, projects, projectNumber: 9 } });
  const user = mount({ destination: saved });
  expect(await screen.findByRole('link', { name: /Fiscal/ })).toBeVisible();
  expect(post).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Alterar destino' }));
  await user.type(
    await screen.findByRole('combobox', { name: 'Projeto' }),
    'vendas',
  );
  await user.click(screen.getByRole('option', { name: /Vendas/ }));
  expect(await screen.findByRole('link', { name: /Vendas/ })).toBeVisible();
});
it('exige nova escolha quando o projeto anterior deixa de estar disponível', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({
      data: { ...single, projectNumber: null, stale: true },
    })
    .mockResolvedValueOnce({ data: single });
  const user = mount({
    destination: { ...saved, projectNumber: 11, projectTitle: 'Antigo' },
  });
  await user.click(
    await screen.findByRole('button', { name: 'Alterar destino' }),
  );
  expect(await screen.findByText(/não está mais disponível/)).toBeVisible();
  expect(post).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('combobox', { name: 'Projeto' }));
  await user.click(screen.getByRole('option', { name: /Fiscal/ }));
  expect(post).toHaveBeenLastCalledWith(path, {
    repository: repo,
    projectNumber: 8,
  });
  expect(await screen.findByRole('link', { name: /Fiscal/ })).toBeVisible();
});
