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
const saved = { owner, repository: repo };
const single = { ...saved, repositories: [repo] };
const multiple = { owner, repositories: [repo, other], repository: null };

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
it('mostra somente o link do único repositório sem exigir projeto nem enviar dados do cliente', async () => {
  post.mockReset().mockResolvedValue({ data: single });
  mount();
  const link = await screen.findByRole('link', { name: 'dm/' + repo });
  expect(link).toHaveAttribute('href', 'https://github.com/dm/' + repo);
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.queryByText(/projeto/i)).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith(path, {});
});

it('busca por especialidade e conclui com uma única escolha', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({ data: multiple })
    .mockResolvedValueOnce({ data: { ...multiple, repository: other } });
  const user = mount();
  await user.type(
    await screen.findByRole('combobox', { name: 'Repositório' }),
    'fiscal',
  );
  await user.click(screen.getByRole('option', { name: other }));
  expect(
    await screen.findByRole('link', { name: 'dm/' + other }),
  ).toHaveAttribute('href', 'https://github.com/dm/' + other);
  expect(post).toHaveBeenNthCalledWith(2, path, { repository: other });
  expect(post).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('combobox')).toBeNull();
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

it('permite consultar novamente quando o repositório se torna visível', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({
      data: { owner, repositories: [], repository: null },
    })
    .mockResolvedValueOnce({ data: single });
  const user = mount();
  await user.click(
    await screen.findByRole('button', { name: 'Consultar novamente' }),
  );
  expect(await screen.findByRole('link', { name: 'dm/' + repo })).toBeVisible();
  expect(post).toHaveBeenLastCalledWith(path, {});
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
it('reutiliza o vínculo salvo e permite alterar apenas o repositório', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({ data: { ...multiple, repository: repo } })
    .mockResolvedValueOnce({ data: { ...multiple, repository: other } });
  const user = mount({ destination: saved });
  expect(await screen.findByRole('link', { name: 'dm/' + repo })).toBeVisible();
  expect(screen.queryByText('Projeto')).toBeNull();
  expect(post).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Alterar repositório' }));
  await user.click(
    await screen.findByRole('combobox', { name: 'Repositório' }),
  );
  await user.click(screen.getByRole('option', { name: other }));
  expect(
    await screen.findByRole('link', { name: 'dm/' + other }),
  ).toBeVisible();
  expect(post).toHaveBeenLastCalledWith(path, { repository: other });
});

it('exige escolha explícita quando o repositório salvo deixa de estar disponível', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({
      data: { ...single, repository: null, stale: true },
    })
    .mockResolvedValueOnce({ data: single });
  const user = mount({ destination: { owner, repository: other } });
  await user.click(
    await screen.findByRole('button', { name: 'Alterar repositório' }),
  );
  expect(await screen.findByText(/não está mais disponível/)).toBeVisible();
  expect(post).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('combobox', { name: 'Repositório' }));
  await user.click(screen.getByRole('option', { name: repo }));
  expect(post).toHaveBeenLastCalledWith(path, { repository: repo });
  expect(await screen.findByRole('link', { name: 'dm/' + repo })).toBeVisible();
});
