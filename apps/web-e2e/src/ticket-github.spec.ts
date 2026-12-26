import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { loginAsSeededUser } from './support/seeded-login';

test('GitHub mantém o vínculo por chamado, bloqueia cliente e desvincula só no Aponta', async ({
  page,
  request,
}) => {
  if (process.env['E2E_GITHUB_OFFLINE'] === 'true') test.setTimeout(90000);
  const connectionString = process.env['DATABASE_URL'];
  test.skip(
    process.env['E2E_TESTING'] !== 'true' || !connectionString,
    'Banco E2E local obrigatório',
  );
  expect(['localhost', '127.0.0.1']).toContain(
    new URL(connectionString!).hostname,
  );
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  const id = randomUUID(),
    other = randomUUID(),
    desk = randomUUID(),
    requester = randomUUID();
  const organizationId = randomUUID();
  const secondCustomer = randomUUID();
  const email = requester + '@e2e.invalid';
  try {
    const seed = await prisma.user.findUniqueOrThrow({
      where: { email: 'agent@aponta.com' },
      select: { password: true },
    });
    await prisma.user.create({
      data: {
        id: requester,
        name: 'Cliente GitHub',
        role: 'CLIENT',
        email,
        password: seed.password,
      },
    });
    await prisma.serviceDesk.create({
      data: {
        id: desk,
        name: 'GitHub ' + desk,
        ticketSections: {
          create: [{ key: 'GENERAL_INFO' }, { key: 'GITHUB' }],
        },
      },
    });
    await prisma.ticket.createMany({
      data: [id, other].map((ticketId) => ({
        id: ticketId,
        protocol: 'TEST-' + ticketId,
        title: 'Verificar vínculo',
        description: 'Teste de integração',
        serviceDeskId: desk,
        requesterId: requester,
      })),
    });
    await loginAsSeededUser(page, 'admin');
    const token = await page.evaluate(
      () => JSON.parse(localStorage.getItem('aponta-auth') || '{}').state.token,
    );
    const headers = { Authorization: 'Bearer ' + token };
    const path = '/api/tickets/' + id + '/github-links';
    async function prepareDelivery() {
      await prisma.permissionGroup.create({
        data: {
          id: desk,
          name: 'Issues ' + desk,
          permissions: ['MANAGE_JIRA_GITHUB_ISSUES'],
          userMembers: {
            create: { user: { connect: { email: 'admin@aponta.com' } } },
          },
        },
      });
      await prisma.organization.create({
        data: { id: organizationId, name: 'Teste Java', acronym: 'acoffline' },
      });
      await prisma.user.update({
        where: { id: requester },
        data: { organizationId },
      });
      const deliveries = '/api/tickets/' + id + '/technical-deliveries';
      const { types } = await (
        await request.get(deliveries, { headers })
      ).json();
      const java = types.find(
        (type: { prefix: string }) => type.prefix === 'snk-java',
      );
      const created = await request.post(deliveries, {
        headers,
        data: { typeId: java.id, specialty: 'fiscal' },
      });
      expect(created.ok()).toBeTruthy();
      const { id: deliveryId } =
        await prisma.ticketTechnicalDelivery.findFirstOrThrow({
          where: { ticketId: id },
        });
      return { deliveryId, deliveries };
    }
    async function resolveDelivery({
      deliveryId,
      deliveries,
    }: {
      deliveryId: string;
      deliveries: string;
    }) {
      const resolve = await request.post(
        deliveries + '/' + deliveryId + '/destination',
        {
          headers,
          data: {},
        },
      );
      expect(resolve.ok()).toBeTruthy();
    }
    if (
      process.env['E2E_GITHUB_OFFLINE'] === 'true' &&
      process.env['GITHUB_LINK_REPOSITORIES'] === ''
    ) {
      const enabled =
        process.env['FEATURE_GITHUB_ISSUES_POR_ENTREGA'] === 'true';
      const repository = 'dmrepositorio/snk-java-fiscal-acoffline';
      const setup = await prepareDelivery();
      await resolveDelivery(setup);
      const { deliveryId } = setup;
      const listing = await (await request.get(path, { headers })).json();
      expect(listing).toMatchObject({
        repositories: [],
        canCreate: enabled,
        requiresDelivery: true,
        issueDestinations: enabled
          ? [expect.objectContaining({ deliveryId, repository })]
          : [],
      });
      const sibling = await (
        await request.get('/api/tickets/' + other + '/github-links', {
          headers,
        })
      ).json();
      expect(sibling).toMatchObject({
        repositories: [],
        canCreate: false,
        issueDestinations: [],
      });
      const save = await request.post(path, {
        headers,
        data: {
          url: 'https://github.com/' + repository + '/issues/46',
          deliveryId,
        },
      });
      expect(save.status()).toBe(enabled ? 201 : 400);
      await page.goto('/tickets/' + id + '?tab=github');
      await page.getByRole('button', { name: /^Issues e PRs/ }).click();
      await expect(
        page.getByRole('heading', {
          name: 'Issues e pull requests do chamado',
        }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Criar issue' }),
      ).toHaveCount(enabled ? 1 : 0);
      await expect(page.getByRole('link', { name: /Issue #46/ })).toHaveCount(
        enabled ? 1 : 0,
      );
      return;
    }
    const address = 'https://github.com/dmrepositorio/aponta/issues/1015';
    await page.goto('/tickets/' + id + '?tab=github');
    const linksView = page.getByRole('button', { name: /^Issues e PRs/ });
    await expect(
      page.getByRole('button', { name: /^Entregas/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    await linksView.click();
    await page
      .getByLabel('URL da issue ou pull request')
      .fill(address + '#issuecomment-1');
    await page.getByRole('button', { name: 'Vincular', exact: true }).click();
    const link = page.getByRole('link', { name: /Issue #1015/ });
    await expect(linksView).toHaveText('Issues e PRs (1)');
    await expect(link).toHaveAttribute('href', address);
    await page.reload();
    await linksView.click();
    await expect(link).toBeVisible();
    const duplicate = await request.post(path, {
      headers,
      data: { url: address },
    });
    expect(duplicate.status()).toBe(409);
    const list = await request.get(path, { headers });
    const { links } = await list.json();
    expect(links).toHaveLength(1);
    const unrelated = await request.delete(
      '/api/tickets/' + other + '/github-links/' + links[0].id,
      { headers },
    );
    expect(unrelated.status()).toBe(404);
    const login = await request.post('/api/auth/login', {
      data: { email, password: 'Password123!' },
    });
    expect(login.ok()).toBeTruthy();
    const session = await login.json();
    const access = session.access_token ?? session.accessToken;
    expect(typeof access).toBe('string');
    const denied = await request.get(path, {
      headers: { Authorization: 'Bearer ' + access },
    });
    expect([403, 404]).toContain(denied.status());
    await page
      .getByRole('button', { name: /Desvincular issue #1015/i })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Desvincular' })
      .click();
    await expect(linksView).toHaveText('Issues e PRs (0)');
    await expect(page.getByText(/Nenhum vínculo/)).toBeVisible();
    await page.reload();
    await linksView.click();
    await expect(linksView).toHaveText('Issues e PRs (0)');
    await expect(page.getByText(/Nenhum vínculo/)).toBeVisible();
    const create = page.getByRole('button', { name: 'Criar issue' });
    if (process.env['E2E_GITHUB_OFFLINE'] === 'true') {
      await create.click();
      await page.getByLabel(/Título da issue/).fill('Título de teste');
      await page.getByLabel(/Descrição da issue/).fill('Texto de teste');
      await page.getByRole('button', { name: 'Revisar' }).click();
      await page.getByRole('checkbox', { name: /Revisei/ }).check();
      const pending = page.waitForRequest((req) =>
        req.url().endsWith('/github-issues'),
      );
      await page.getByRole('button', { name: 'Publicar no GitHub' }).click();
      const payload = (await pending).postDataJSON();
      const issue = page.getByRole('link', { name: /Issue #12345/ });
      await expect(issue).toBeVisible();
      await page.reload();
      await linksView.click();
      await expect(issue).toBeVisible();
      const publishPath = '/api/tickets/' + id + '/github-issues';
      const replay = await request.post(publishPath, {
        headers,
        data: payload,
      });
      expect([200, 201, 409]).toContain(replay.status());
      const forbidden = await request.post(publishPath, {
        headers: { Authorization: 'Bearer ' + access },
        data: { ...payload, requestId: randomUUID() },
      });
      expect([403, 404]).toContain(forbidden.status());
      const refreshed = await request.get(path, { headers });
      expect((await refreshed.json()).links).toHaveLength(1);

      const { deliveryId, deliveries } = await prepareDelivery();
      const bypass = await request.post(path, {
        headers,
        data: { url: address },
      });
      expect([400, 409]).toContain(bypass.status());
      const bypassCreate = await request.post(publishPath, {
        headers,
        data: { ...payload, requestId: randomUUID() },
      });
      expect([400, 409]).toContain(bypassCreate.status());
      const repository = 'dmrepositorio/snk-java-fiscal-acoffline';
      await resolveDelivery({ deliveryId, deliveries });
      const issueUrl = 'https://github.com/' + repository + '/issues/';
      const scoped = await (await request.get(path, { headers })).json();
      expect(scoped.repositories).toEqual(['dmrepositorio/aponta']);
      expect(scoped.issueDestinations).toContainEqual(
        expect.objectContaining({ deliveryId, repository }),
      );
      const privatePR = await request.post(path, {
        headers,
        data: { url: issueUrl.replace('/issues/', '/pull/') + '46' },
      });
      expect(privatePR.status()).toBe(400);
      const wrongType = await request.post(path, {
        headers,
        data: { url: issueUrl + '45', deliveryId },
      });
      expect([400, 409]).toContain(wrongType.status());
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await linksView.click();
      await expect(issue).toBeVisible();
      await page
        .getByLabel('URL da issue ou pull request')
        .fill(issueUrl + '46');
      await page.getByRole('button', { name: 'Vincular', exact: true }).click();
      await expect(page.getByRole('link', { name: /Issue #46/ })).toBeVisible();
      await create.click();
      await page.getByLabel(/Título da issue/).fill('Entrega fiscal');
      await page.getByLabel(/Descrição da issue/).fill('Revisar documento');
      await page.getByRole('button', { name: 'Revisar' }).click();
      await expect(
        page.getByRole('dialog').getByText(repository, { exact: true }),
      ).toBeVisible();
      await page.getByRole('checkbox', { name: /Revisei/ }).check();
      const posting = page.waitForResponse((response) =>
        response.url().endsWith('/github-issues'),
      );
      await page.getByRole('button', { name: 'Publicar no GitHub' }).click();
      const published = await posting;
      expect(await published.json()).toMatchObject({
        number: 47,
        linked: false,
      });
      await page.reload();
      await linksView.click();
      await page.getByRole('button', { name: /Retomar vínculo/ }).click();
      await expect(page.getByRole('link', { name: /Issue #47/ })).toBeVisible();
      await page.reload();
      await linksView.click();
      await expect(linksView).toHaveText('Issues e PRs (3)');
      const final = await (await request.get(path, { headers })).json();
      expect(final.pendingIssues).toEqual([]);
      // A mudança de cliente deve esconder inclusive os vínculos já gravados.
      await prisma.organization.create({
        data: { id: secondCustomer, name: 'Outro cliente', acronym: 'xyz' },
      });
      const switchCustomer = (commercialOrganizationId: string | null) =>
        prisma.ticket.update({
          where: { id },
          data: { commercialOrganizationId },
        });
      await switchCustomer(secondCustomer);
      const hidden = await (await request.get(path, { headers })).json();
      expect(hidden).toMatchObject({
        issueDestinations: [],
        pendingIssues: [],
        uncertainIssues: [],
        canCreate: false,
      });
      expect(JSON.stringify(hidden)).not.toContain(repository);
      const privateLink = final.links.find(
        (link: { number: number }) => link.number === 47,
      );
      expect(
        (
          await request.delete(path + '/' + privateLink.id, { headers })
        ).status(),
      ).toBe(404);
      const crossCustomer = await request.post(path, {
        headers,
        data: { url: issueUrl + '46', deliveryId },
      });
      expect(crossCustomer.status()).toBe(409);
      await switchCustomer(null);
      const removal = await request.delete(deliveries + '/' + deliveryId, {
        headers,
      });
      expect(removal.status()).toBe(409);
      expect(final.links).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ number: 12345, deliveryId: null }),
          expect.objectContaining({ number: 46, deliveryId, repository }),
          expect.objectContaining({ number: 47, deliveryId, repository }),
        ]),
      );
      // O transporte falhou sem devolver número. Resolver as duas possibilidades
      // por tentativa e provar que nenhuma delas prende a entrega após desvincular.
      for (const found of [true, false]) {
        const requestId = randomUUID();
        const uncertain = await request.post(publishPath, {
          headers,
          data: {
            ...payload,
            repository,
            deliveryId,
            title: 'Resposta perdida',
            requestId,
          },
        });
        expect(uncertain.status()).toBe(504);
        const listing = await (await request.get(path, { headers })).json();
        expect(listing.uncertainIssues).toEqual([
          expect.objectContaining({ requestId, deliveryId, repository }),
        ]);
        await page.reload();
        await linksView.click();
        await page.getByRole('button', { name: 'Resolver pendência' }).click();
        const dialog = page.getByRole('dialog');
        if (found)
          await dialog
            .getByLabel('URL da issue encontrada')
            .fill(issueUrl + '48');
        else
          await dialog
            .getByRole('checkbox', { name: /Conferi no GitHub/ })
            .check();
        const resolving = page.waitForResponse((r) =>
          r.url().endsWith('/github-issues/reconcile'),
        );
        await dialog
          .getByRole('button', { name: 'Confirmar resolução' })
          .click();
        expect((await resolving).ok()).toBeTruthy();
        await expect(dialog).toBeHidden();
        const resolved = await (await request.get(path, { headers })).json();
        expect(resolved.uncertainIssues).toEqual([]);
        expect(resolved.links).toHaveLength(4);
        expect(resolved.links).toContainEqual(
          expect.objectContaining({ number: 48, deliveryId }),
        );
      }
      const { links: current } = await (
        await request.get(path, { headers })
      ).json();
      for (const item of current) {
        if (item.deliveryId === deliveryId)
          expect(
            (await request.delete(path + '/' + item.id, { headers })).ok(),
          ).toBeTruthy();
      }
      expect(
        (await request.delete(deliveries + '/' + deliveryId, { headers })).ok(),
      ).toBeTruthy();
    } else {
      await expect(create).toHaveCount(0);
    }
  } finally {
    await prisma.ticket.deleteMany({ where: { id: { in: [id, other] } } });
    await prisma.serviceDesk.deleteMany({ where: { id: desk } });
    await prisma.user.deleteMany({ where: { id: requester } });
    await prisma.permissionGroup.deleteMany({ where: { id: desk } });
    await prisma.organization.deleteMany({
      where: { id: { in: [organizationId, secondCustomer] } },
    });
    await prisma.$disconnect();
  }
});
