import { screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { openTicket } from './__mocks__/openGithubTicket';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const destination = {
  deliveryId: 'd1',
  typeName: 'Java',
  repository: 'dm/snk-java-abc',
};
const attempt = {
  ...destination,
  requestId: 'efacf2c8-a59d-482f-9387-2544b9e8e11f',
  createdAt: '2026-12-26T14:35:00.000Z',
};
const endpoint = '/tickets/t1/github-issues/reconcile';
const found = 'https://github.com/dm/snk-java-abc/issues/47';
const button = (name: string) => screen.getByRole('button', { name });
const checkbox = () =>
  screen.getByRole('checkbox', { name: /Conferi no GitHub/ });
const confirm = () => button('Confirmar resolução');

async function openIssues(uncertainIssues = [attempt], canManage = true) {
  const user = await openTicket({
    canManage,
    canCreate: true,
    github: {
      requiresDelivery: true,
      repositories: [destination.repository],
      issueDestinations: [destination],
      get uncertainIssues() {
        return [...uncertainIssues];
      },
    },
  });
  await user.click(
    await screen.findByRole('button', { name: /^Issues e PRs/ }),
  );
  await screen.findByRole('heading', { name: /Issues e pull requests/ });
  return user;
}

it('permite conferir a tentativa depois de recarregar e envia apenas a URL de issue do repositório certo', async () => {
  const user = await openIssues();
  expect(
    screen.getByRole('link', { name: 'Conferir no GitHub' }),
  ).toHaveAttribute('href', 'https://github.com/dm/snk-java-abc/issues');
  expect(screen.getByText(/26\/12\/2026/)).toBeVisible();
  await user.click(button('Resolver pendência'));
  expect(confirm()).toBeDisabled();
  const field = screen.getByLabelText(/URL da issue encontrada/);
  for (const url of [
    found.replace('java', 'bd'),
    found.replace('/issues/', '/pull/'),
  ]) {
    await user.click(field);
    await user.paste(url);
    expect(confirm()).toBeDisabled();
    await user.clear(field);
  }
  await user.paste(found + '?foo=1#bar');
  expect(checkbox()).toBeDisabled();
  await user.click(confirm());
  expect(api.post).toHaveBeenCalledExactlyOnceWith(endpoint, {
    requestId: attempt.requestId,
    confirmed: true,
    url: found,
  });
});

it('exige declaração explícita sem criação, cancelar limpa a escolha e confirmar não republica', async () => {
  const user = await openIssues();
  await user.click(button('Resolver pendência'));
  await user.click(checkbox());
  expect(screen.getByLabelText(/URL da issue encontrada/)).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(api.post).not.toHaveBeenCalled();
  await user.click(button('Resolver pendência'));
  expect(checkbox()).not.toBeChecked();
  expect(confirm()).toBeDisabled();
  await user.click(checkbox());
  await user.click(confirm());
  expect(api.post).toHaveBeenCalledExactlyOnceWith(endpoint, {
    requestId: attempt.requestId,
    confirmed: true,
    url: null,
  });
});

it('mostra erro e permite corrigir o vínculo sem reenviar a publicação', async () => {
  const user = await openIssues();
  vi.mocked(api.post).mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 409 },
  });
  await user.click(button('Resolver pendência'));
  await user.click(checkbox());
  await user.click(confirm());
  expect(
    await within(screen.getByRole('dialog')).findByRole('alert'),
  ).toBeVisible();
  expect(api.post).toHaveBeenCalledTimes(1);
});

it('mantém tentativas e ações restritas a gestores', async () => {
  await openIssues([attempt], false);
  expect(
    screen.queryByRole('button', { name: 'Resolver pendência' }),
  ).toBeNull();
  expect(screen.queryByRole('link', { name: 'Conferir no GitHub' })).toBeNull();
});

it('atualiza a lista após timeout da publicação, sem reenviar o texto', async () => {
  const attempts: (typeof attempt)[] = [];
  const user = await openIssues(attempts);
  await user.click(button('Criar issue'));
  await user.type(screen.getByLabelText(/Título da issue/), 'Teste');
  await user.type(screen.getByLabelText(/Descrição da issue/), 'Texto');
  await user.click(button('Revisar'));
  await user.click(screen.getByRole('checkbox', { name: /Revisei/ }));
  vi.mocked(api.post).mockImplementationOnce(async () => {
    attempts.push(attempt);
    throw new Error('timeout');
  });
  await user.click(button('Publicar no GitHub'));
  expect(
    await screen.findByRole('button', { name: 'Resolver pendência' }),
  ).toBeVisible();
  expect(api.post).toHaveBeenCalledTimes(1);
});
