import { screen, within, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { endpoint, openTicket } from './__mocks__/openGithubTicket';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const java = {
  deliveryId: 'java1',
  typeName: 'Java',
  repository: 'dm/snk-java-abc',
};
const database = {
  deliveryId: 'bd1',
  typeName: 'Banco',
  repository: 'dm/snk-bd-abc',
};
const url = 'https://github.com/dm/snk-java-abc/issues/85';
const address = () => screen.getByLabelText('URL da issue ou pull request');
const button = (name: string) => screen.getByRole('button', { name });
async function openLinks(issueDestinations = [java], extra = {}) {
  const user = await openTicket({
    canCreate: true,
    github: {
      requiresDelivery: true,
      issueDestinations,
      repositories: [java.repository, database.repository],
      ...extra,
    },
  });
  await user.click(
    await screen.findByRole('button', { name: /^Issues e PRs/ }),
  );
  await screen.findByLabelText('URL da issue ou pull request');
  return user;
}

it('vincula URL apenas à entrega do mesmo repositório', async () => {
  const user = await openLinks([java, database]);
  await user.click(address());
  await user.paste(url + '?foo=bar');
  expect(
    screen.queryByRole('combobox', { name: /Entrega técnica/ }),
  ).toBeNull();
  await user.click(button('Vincular'));
  expect(api.post).toHaveBeenCalledWith(endpoint, {
    url,
    deliveryId: java.deliveryId,
  });
});

it('bloqueia issue sem entrega elegível, mantendo PRs avulsos', async () => {
  const user = await openLinks([]);
  expect(screen.queryByRole('button', { name: 'Criar issue' })).toBeNull();
  expect(screen.getByText(/lista de repositórios permitidos/)).toBeVisible();
  await user.click(address());
  await user.paste(url);
  expect(button('Vincular')).toBeDisabled();
  await user.clear(address());
  await user.paste(url.replace('/issues/', '/pull/'));
  await user.click(button('Vincular'));
  expect(api.post).toHaveBeenCalledExactlyOnceWith(endpoint, {
    url: url.replace('/issues/', '/pull/'),
  });
});

it('pede escolha entre entregas do mesmo repositório, sem levar a escolha a outra URL', async () => {
  const user = await openLinks([
    java,
    { ...java, typeName: 'Java fiscal', deliveryId: 'java2' },
  ]);
  await user.click(address());
  await user.paste(url);
  expect(button('Vincular')).toBeDisabled();
  await user.click(screen.getByRole('combobox', { name: /Entrega técnica/ }));
  await user.click(screen.getByRole('option', { name: /Java fiscal/ }));
  expect(button('Vincular')).toBeEnabled();
  await user.clear(address());
  await user.paste(url.replace(java.repository, database.repository));
  expect(button('Vincular')).toBeDisabled();
  await user.clear(address());
  await user.paste(url);
  expect(button('Vincular')).toBeDisabled();
  expect(api.post).not.toHaveBeenCalled();
});

it('revisa a única entrega e publica o texto apenas no destino confirmado', async () => {
  const user = await openLinks();
  await user.click(button('Criar issue'));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.queryByRole('combobox')).toBeNull();
  await user.type(dialog.getByLabelText(/Título da issue/), 'Teste');
  await user.type(dialog.getByLabelText(/Descrição da issue/), 'Corpo');
  await user.click(button('Revisar'));
  expect(dialog.getByText('Java')).toBeVisible();
  expect(dialog.getByText(java.repository)).toBeVisible();
  await user.click(dialog.getByRole('checkbox'));
  await user.click(button('Publicar no GitHub'));
  expect(api.post).toHaveBeenCalledWith('/tickets/t1/github-issues', {
    repository: java.repository,
    deliveryId: java.deliveryId,
    title: 'Teste',
    body: 'Corpo',
    requestId: expect.any(String),
    confirmed: true,
  });
});

it('exige nova revisão após trocar a entrega', async () => {
  const user = await openLinks([java, database]);
  await user.click(button('Criar issue'));
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByLabelText(/Título da issue/), 'Teste');
  await user.type(dialog.getByLabelText(/Descrição da issue/), 'Texto');
  expect(button('Revisar')).toBeDisabled();
  async function choose(name: RegExp) {
    await user.click(dialog.getByRole('combobox', { name: /Entrega técnica/ }));
    await user.click(screen.getByRole('option', { name }));
    await user.click(button('Revisar'));
  }
  await choose(/Java/);
  await user.click(dialog.getByRole('checkbox'));
  await user.click(button('Editar'));
  await choose(/Banco/);
  expect(dialog.getByText(database.repository)).toBeVisible();
  expect(button('Publicar no GitHub')).toBeDisabled();
  expect(api.post).not.toHaveBeenCalled();
});

it('retoma somente a associação pendente após reabrir o chamado', async () => {
  const user = await openLinks([java], {
    canCreate: false,
    pendingIssues: [{ ...java, number: 85 }],
  });
  expect(screen.getByText('Vínculo pendente')).toBeVisible();
  expect(screen.getByRole('link', { name: /Issue #85/ })).toHaveAttribute(
    'href',
    url,
  );
  await user.click(button('Retomar vínculo'));
  expect(api.post).toHaveBeenCalledExactlyOnceWith(endpoint, {
    url,
    deliveryId: java.deliveryId,
  });
});

it('atualiza opções de issue quando o destino único é salvo automaticamente', async () => {
  vi.mocked(api.post).mockResolvedValueOnce({
    data: {
      owner: 'dm',
      repository: 'snk-java-abc',
      repositories: ['snk-java-abc'],
    },
  });
  await openTicket({
    technical: {
      destinationsEnabled: true,
      deliveries: [
        { id: 'java1', typeName: 'Java', repositoryName: 'snk-java-abc' },
      ],
    },
  });
  await screen.findByRole('link', { name: java.repository });
  await waitFor(() =>
    expect(
      vi.mocked(api.get).mock.calls.filter(([path]) => path === endpoint)
        .length,
    ).toBeGreaterThan(1),
  );
});

const issueConflict = {
  isAxiosError: true,
  response: {
    status: 409,
    data: { message: 'Esta entrega possui issues vinculadas ou pendentes.' },
  },
};

it.each(['remover', 'alterar'])(
  'orienta sobre issues ao tentar %s uma entrega com vínculos ativos',
  async (action) => {
    const user = await openTicket({
      technical: {
        destinationsEnabled: true,
        deliveries: [
          {
            id: java.deliveryId,
            typeName: java.typeName,
            repositoryName: 'snk-java-abc',
            destination: { owner: 'dm', repository: 'snk-java-abc' },
          },
        ],
      },
    });
    if (action === 'remover') {
      vi.mocked(api.delete).mockRejectedValueOnce(issueConflict);
      await user.click(
        await screen.findByRole('button', {
          name: /Remover entrega snk-java-abc/,
        }),
      );
      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Remover',
        }),
      );
    } else {
      vi.mocked(api.post).mockRejectedValueOnce(issueConflict);
      await user.click(
        await screen.findByRole('button', { name: 'Alterar repositório' }),
      );
    }
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /issues vinculadas ou pendentes/,
    );
  },
);

it('distingue entregas do mesmo tipo que usam o mesmo repositório', async () => {
  const fiscal = { ...java, repository: 'dm/snk-java-fiscal-abc' };
  const user = await openTicket({
    canCreate: true,
    technical: {
      deliveries: [
        { id: 'java1', typeName: 'Java', repositoryName: 'snk-java-abc' },
        {
          id: 'java2',
          typeName: 'Java',
          repositoryName: 'snk-java-fiscal-abc',
        },
      ],
    },
    github: {
      requiresDelivery: true,
      issueDestinations: [fiscal, { ...fiscal, deliveryId: 'java2' }],
      repositories: [fiscal.repository],
    },
  });
  await user.click(
    await screen.findByRole('button', { name: /^Issues e PRs/ }),
  );
  await user.click(button('Criar issue'));
  await user.click(screen.getByRole('combobox', { name: /Entrega técnica/ }));
  const options = screen
    .getAllByRole('option')
    .map((option) => option.textContent);
  expect(new Set(options).size).toEqual(options.length);
  expect(options.some((label) => label?.includes('snk-java-abc'))).toBe(true);
});

it('vincula por teclado a issue privada fora da lista global e recusa o PR do mesmo destino', async () => {
  const user = await openLinks([java], { repositories: ['dm/aponta'] });
  await user.click(address());
  await user.paste(url.replace('/issues/', '/pull/'));
  await user.keyboard('{Enter}');
  expect(api.post).not.toHaveBeenCalled();
  expect(screen.getByText(/Informe a URL/)).toBeVisible();
  await user.clear(address());
  await user.paste(url);
  expect(screen.getByText('Entrega técnica · Java')).toBeVisible();
  await user.keyboard('{Enter}');
  expect(api.post).toHaveBeenCalledExactlyOnceWith(endpoint, {
    url,
    deliveryId: java.deliveryId,
  });
});

it('permite revisar e publicar na entrega privada com a lista global vazia', async () => {
  const user = await openLinks([java], { repositories: [] });
  expect(screen.queryByText(/Nenhum repositório habilitado/)).toBeNull();
  await user.click(button('Criar issue'));
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByLabelText(/Título da issue/), 'Teste');
  await user.type(dialog.getByLabelText(/Descrição da issue/), 'Corpo');
  await user.click(button('Revisar'));
  expect(dialog.getByText(java.repository)).toBeVisible();
  await user.click(dialog.getByRole('checkbox'));
  await user.click(button('Publicar no GitHub'));
  expect(api.post).toHaveBeenCalledExactlyOnceWith(
    '/tickets/t1/github-issues',
    {
      repository: java.repository,
      deliveryId: java.deliveryId,
      title: 'Teste',
      body: 'Corpo',
      requestId: expect.any(String),
      confirmed: true,
    },
  );
});
