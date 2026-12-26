import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, waitFor } from '@testing-library/react';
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

const empty = { owner, repositories: [], repository: null };
const available = { ...empty, creation: 'available' };
const confirmationId = 'confirmation';
const preview = {
  owner,
  name: repo,
  private: true,
  template: 'modelo-java',
  confirmationId,
};
const base = path.replace('/destination', '/repository');
const create = 'Criar repositório';
const confirm = 'Confirmar criação';
const resume = 'Retomar vínculo';
const button = (name: string) => screen.findByRole('button', { name });
function start() {
  post
    .mockReset()
    .mockResolvedValueOnce({ data: available })
    .mockResolvedValueOnce({ data: preview });
  return mount();
}
it('mostra a prévia privada pelo teclado e devolve o foco ao cancelar sem criar', async () => {
  const user = start();
  const trigger = await button(create);
  expect(screen.queryByRole('link')).toBeNull();
  trigger.focus();
  await user.keyboard('{Enter}');
  const dialog = await screen.findByRole('dialog', {
    name: 'Criar repositório privado',
  });
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  for (const value of [owner, repo, preview.template, 'Privada'])
    expect(within(dialog).getByText(value)).toBeVisible();
  expect(post).toHaveBeenLastCalledWith(
    base + '/preview',
    {},
    { timeout: 60000 },
  );
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(trigger).toHaveFocus();
  expect(post).toHaveBeenCalledTimes(2);
});
it('confirma apenas o identificador, bloqueia envio duplo e atualiza a lista persistida', async () => {
  const before = vi.mocked(api.get).mock.calls.length;
  const user = start();
  let done!: (value: { data: typeof saved; status: number }) => void;
  post.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        done = resolve;
      }),
  );
  await user.click(await button(create));
  const send = await button(confirm);
  await user.click(send);
  expect(send).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBeVisible();
  expect(post).toHaveBeenLastCalledWith(
    base + '/confirm',
    { confirmationId },
    { timeout: 60000 },
  );
  expect(post).toHaveBeenCalledTimes(3);
  done({ status: 200, data: saved });
  expect(await screen.findByRole('link', { name: 'dm/' + repo })).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(before + 2));
});
it.each([
  { creation: 'restricted' },
  { creation: 'pending' },
  { stale: true },
  { stale: true, creation: 'available' },
])('não permite criação nem atalho manual no estado %j', async (mode) => {
  post.mockReset().mockResolvedValueOnce({ data: { ...empty, ...mode } });
  mount();
  await button('Consultar novamente');
  expect(screen.queryByRole('button', { name: create })).toBeNull();
  expect(screen.queryByRole('button', { name: resume })).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});
it.each(['timeout', 'pending'])(
  'retoma após %s usando a mesma confirmação e sem nova prévia',
  async (mode) => {
    const user = start();
    if (mode === 'timeout') post.mockRejectedValueOnce(new Error('segredo'));
    else post.mockResolvedValueOnce({ status: 202, data: { pending: true } });
    post.mockResolvedValueOnce({ status: 200, data: saved });
    await user.click(await button(create));
    await user.click(await button(confirm));
    const retry = await button(resume);
    expect(screen.queryByRole('button', { name: create })).toBeNull();
    expect(screen.queryByText(/segredo/)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(retry);
    expect(
      await screen.findByRole('link', { name: 'dm/' + repo }),
    ).toBeVisible();
    expect(post.mock.calls.slice(-2)).toEqual([
      [base + '/confirm', { confirmationId }, { timeout: 60000 }],
      [base + '/confirm', { confirmationId }, { timeout: 60000 }],
    ]);
  },
);
it('não expõe erro interno em prévia indisponível e aceita nova consulta', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({ data: available })
    .mockRejectedValueOnce(new Error('segredo'))
    .mockResolvedValueOnce({ data: single });
  const user = mount();
  await user.click(await button(create));
  expect(await screen.findByRole('alert')).not.toHaveTextContent('segredo');
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(await button('Consultar novamente'));
  expect(await screen.findByRole('link', { name: 'dm/' + repo })).toBeVisible();
});
it('descarta confirmação vencida e pede nova consulta', async () => {
  const user = start();
  post.mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 409, data: { message: 'segredo' } },
  });
  await user.click(await button(create));
  await user.click(await button(confirm));
  expect(await screen.findByRole('alert')).toHaveTextContent(/consult/i);
  expect(screen.queryByText(/segredo/)).toBeNull();
  expect(screen.queryByRole('button', { name: resume })).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('orienta sobre acesso parcial do App sem oferecer criação', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({ data: { ...empty, creation: 'incomplete' } });
  mount();
  expect(await screen.findByText(/acesso completo/i)).toBeVisible();
  expect(screen.queryByRole('button', { name: create })).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
});
it('pede ajuda do administrador se não houver modelo', async () => {
  post
    .mockReset()
    .mockResolvedValueOnce({ data: { ...empty, creation: 'model-required' } });
  mount();
  expect(await screen.findByText(/administrador.*modelo/i)).toBeVisible();
  expect(screen.queryByRole('button', { name: create })).toBeNull();
});
