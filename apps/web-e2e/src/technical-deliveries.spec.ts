import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { verifyGeneratedIssue } from './support/generated-issue';
import { loginAsSeededUser } from './support/seeded-login';

test('Entregas técnicas validam cliente, catálogo e escopo sem acessar o GitHub', async ({
  page,
  request,
}) => {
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
  const organizationId = randomUUID(),
    second = randomUUID();
  const email = requester + '@e2e.invalid';
  try {
    await prisma.organization.createMany({
      data: [organizationId, second].map((id) => ({ id, name: 'Teste ' + id })),
    });
    const seed = await prisma.user.findUniqueOrThrow({
      where: { email: 'agent@aponta.com' },
      select: { password: true },
    });
    await prisma.user.create({
      data: {
        id: requester,
        organizationId,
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
    const path = '/api/tickets/' + id + '/technical-deliveries';
    const client = '/api/organizations/' + organizationId;
    const offline = process.env['E2E_DESTINATIONS_OFFLINE'] === 'true';
    const code = offline ? 'acoffline' : 'ac' + organizationId.slice(0, 8);
    const before = await request.get(path, { headers });
    expect(before.ok()).toBeTruthy();
    const { types } = await before.json();
    const templates = {
      'snk-addon': 'template-snk-addon',
      'snk-java': 'template-snk-java',
      'snk-bd': 'template-snk-bd',
      'snk-ireport': 'template-snk-ireport',
      'snk-integracao': 'template-snk-integracao',
    };
    for (const [prefix, templateRepository] of Object.entries(templates)) {
      expect(types).toContainEqual(
        expect.objectContaining({ prefix, templateRepository, active: true }),
      );
    }
    const java = types.find(
      (type: { prefix: string }) => type.prefix === 'snk-java',
    );
    expect(java).toBeTruthy();
    const creation = { typeId: java.id, specialty: 'Fiscal' };
    expect(
      (await request.post(path, { headers, data: creation })).status(),
    ).toBe(409);
    const changed = await request.patch(client, {
      headers,
      data: { acronym: code.toUpperCase() },
    });
    expect(changed.ok()).toBeTruthy();
    expect((await changed.json()).acronym).toBe(code);
    const duplicate = await request.patch('/api/organizations/' + second, {
      headers,
      data: { acronym: code },
    });
    expect(duplicate.status()).toBe(409);
    const conflict = await request.post('/api/development-types', {
      headers,
      data: { name: 'Duplicado', prefix: 'snk-web', aliases: ['snk-integra'] },
    });
    expect(conflict.status()).toBe(409);
    await page.goto('/tickets/' + id + '?tab=github');
    await page.getByRole('button', { name: 'Nova entrega' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').click();
    await dialog.getByRole('option', { name: 'Java', exact: true }).click();
    await dialog.getByLabel(/Especialidade/).fill('Fiscal');
    const suggested = 'snk-java-fiscal-' + code;
    await expect(dialog.getByText(suggested)).toBeVisible();
    await dialog.getByRole('button', { name: 'Adicionar entrega' }).click();
    await expect(dialog).toBeHidden();
    const repositoryLink = page.getByRole('link', {
      name: 'dmrepositorio/' + suggested,
    });
    if (offline) await expect(repositoryLink).toBeVisible();
    await page.reload();
    const repositoryLabel = page.getByText(
      offline ? 'dmrepositorio/' + suggested : suggested,
      { exact: true },
    );
    await expect(repositoryLabel).toBeVisible();
    if (offline) {
      await expect(repositoryLink).toHaveAttribute(
        'href',
        'https://github.com/dmrepositorio/' + suggested,
      );
      await expect(page.getByText(suggested, { exact: true })).toHaveCount(0);
    }
    expect(
      (await request.post(path, { headers, data: creation })).status(),
    ).toBe(409);
    const stored = await prisma.ticketTechnicalDelivery.findFirstOrThrow({
      where: { ticketId: id },
    });
    expect(stored.organizationId).toBe(organizationId);
    if (offline) {
      await expect(page.locator('a[href*="/projects/"]')).toHaveCount(0);
      expect(stored.githubRepository).toBe(suggested);
      expect(stored.githubOwner).toBe('dmrepositorio');
      const destination = path + '/' + stored.id + '/destination';
      const results = await request.get(path, { headers });
      expect((await results.json()).deliveries[0].destination).toEqual({
        repository: suggested,
        owner: 'dmrepositorio',
      });
      const invalid = await request.post(destination, {
        headers,
        data: { repository: 'snk-java-fiscal-xyz' },
      });
      expect(invalid.status()).toBe(400);
      const wrongTicket = await request.post(
        '/api/tickets/' +
          other +
          '/technical-deliveries/' +
          stored.id +
          '/destination',
        { headers, data: {} },
      );
      expect(wrongTicket.status()).toBe(404);
    } else await expect(repositoryLink).toHaveCount(0);
    const catalog = await request.post('/api/development-types', {
      headers,
      data: {
        name: 'Teste ' + code,
        prefix: 'teste-' + code,
        aliases: ['legado-' + code],
        templateRepository: 'template-teste',
      },
    });
    expect(catalog.status()).toBe(201);
    const custom = await catalog.json();
    const another = await request.post(path, {
      headers,
      data: { typeId: custom.id },
    });
    expect(another.status()).toBe(201);
    const extra = await another.json();
    expect(extra.repositoryName).toBe('teste-' + code + '-' + code);
    if (offline) {
      const first = path + '/' + extra.id + '/repository';
      const post = (route: string, body: object = {}) =>
        request.post(route, { headers, data: body });
      expect((await post(first + '/preview')).status()).toBe(403);
      await prisma.permissionGroup.create({
        data: {
          id: desk,
          name: 'Criação ' + desk,
          permissions: [
            'CREATE_GITHUB_REPOSITORIES',
            'MANAGE_JIRA_GITHUB_ISSUES',
          ],
          userMembers: {
            create: { user: { connect: { email: 'admin@aponta.com' } } },
          },
        },
      });
      const secondPath = '/api/tickets/' + other + '/technical-deliveries';
      const secondDelivery = await (
        await post(secondPath, { typeId: custom.id })
      ).json();
      const paths = [
        first,
        secondPath + '/' + secondDelivery.id + '/repository',
      ];
      const confirmations = await Promise.all(
        paths.map(async (base) => {
          const response = await post(base + '/preview');
          expect(response.status()).toBe(200);
          expect(response.headers()['cache-control']).toContain('no-store');
          const preview = await response.json();
          expect(preview).toMatchObject({
            private: true,
            template: 'template-teste',
            name: extra.repositoryName,
          });
          return { confirmationId: preview.confirmationId };
        }),
      );
      const where = { organizationId };
      expect(await prisma.repositoryReservation.count({ where })).toBe(0);
      const results = await Promise.all(
        paths.map((base, i) => post(base + '/confirm', confirmations[i])),
      );
      expect(results.map((r) => r.status()).sort()).toEqual([202, 409]);
      const winner = results.findIndex((r) => r.status() === 202);
      expect(await prisma.repositoryReservation.count({ where })).toBe(1);
      const removal = await request.delete(
        paths[winner].replace('/repository', ''),
        { headers },
      );
      expect(removal.status()).toBe(409);
      const winnerId = winner === 0 ? id : other;
      await page.goto('/tickets/' + winnerId + '?tab=github');
      await page.reload();
      await page.getByRole('button', { name: 'Retomar vínculo' }).click();
      await expect(
        page.getByRole('link', {
          name: 'dmrepositorio/' + extra.repositoryName,
          exact: true,
        }),
      ).toBeVisible();
      expect(
        await prisma.repositoryReservation.findFirst({ where }),
      ).toMatchObject({ state: 'linked', remoteId: '5001' });
      expect(
        (
          await post(paths[winner] + '/confirm', confirmations[winner])
        ).status(),
      ).toBe(200);

      const mobile = await (
        await post(path, { typeId: custom.id, specialty: 'mobile' })
      ).json();
      const reviewPath = path + '/' + mobile.id + '/repository';
      const old = await (await post(reviewPath + '/preview')).json();
      expect(old.specialty).toBe('mobile');
      const collision = await post(reviewPath + '/preview', { specialty: '' });
      expect(collision.status()).toBe(409);
      expect(
        (
          await post(reviewPath + '/confirm', {
            confirmationId: old.confirmationId,
          })
        ).status(),
      ).toBe(409);
      const revised = await (
        await post(reviewPath + '/preview', { specialty: 'financeiro' })
      ).json();
      expect(revised.name).toBe('teste-acoffline-financeiro-acoffline');
      const revisedAgain = await (
        await post(reviewPath + '/preview', { specialty: 'Logistica' })
      ).json();
      expect(revisedAgain.name).toBe('teste-acoffline-logistica-acoffline');
      expect(
        (
          await post(reviewPath + '/confirm', {
            confirmationId: revised.confirmationId,
          })
        ).status(),
      ).toBe(409);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/tickets/' + id + '?tab=github');
      await page.reload();
      const start = page.getByRole('button', {
        name: 'Criar repositório',
        exact: true,
      });
      await start.focus();
      await page.keyboard.press('Enter');
      await expect(
        dialog.getByText('template-teste', { exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByText(mobile.repositoryName, { exact: true }),
      ).toBeVisible();
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBeTruthy();
      const specialty = dialog.getByLabel(/Nome do repositório/);
      const confirmCreation = dialog.getByRole('button', {
        name: 'Confirmar criação',
      });
      await expect(specialty).toHaveValue('mobile');
      await specialty.fill('financeiro');
      await expect(confirmCreation).toBeDisabled();
      await expect(
        dialog.getByText(revised.name, { exact: true }),
      ).toBeVisible();
      await expect(confirmCreation).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect(specialty).toHaveValue('mobile');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      expect(await prisma.repositoryReservation.count({ where })).toBe(1);
      await start.click();
      await expect(specialty).toHaveValue('mobile');
      await specialty.fill('');
      await expect(dialog.getByRole('alert')).toBeVisible();
      await expect(confirmCreation).toBeDisabled();
      await specialty.fill('financeiro');
      await expect(
        dialog.getByText(revised.name, { exact: true }),
      ).toBeVisible();
      await confirmCreation.click();
      const mobileLink = page.getByRole('link', {
        name: 'dmrepositorio/' + revised.name,
        exact: true,
      });
      await expect(mobileLink).toBeVisible();
      await page.reload();
      await expect(mobileLink).toBeVisible();
      await verifyGeneratedIssue(
        request,
        headers,
        post,
        id,
        mobile.id,
        revised.name,
      );
      expect(
        await prisma.ticketTechnicalDelivery.findUniqueOrThrow({
          where: { id: mobile.id },
        }),
      ).toMatchObject({
        specialty: 'financeiro',
        repositoryName: revised.name,
        githubRepository: revised.name,
      });
      expect(
        await prisma.repositoryReservation.count({
          where: { ...where, state: 'linked' },
        }),
      ).toBe(2);
      expect(
        (await request.delete(path + '/' + mobile.id, { headers })).ok(),
      ).toBeTruthy();
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    const disable = await request.patch('/api/development-types/' + custom.id, {
      headers,
      data: { active: false },
    });
    expect(disable.ok()).toBeTruthy();
    expect(
      (
        await prisma.developmentType.findUniqueOrThrow({
          where: { id: custom.id },
        })
      ).templateRepository,
    ).toBe('template-teste');
    const cleared = await request.patch('/api/development-types/' + custom.id, {
      headers,
      data: { templateRepository: null },
    });
    expect(cleared.ok()).toBeTruthy();
    const listed = await request.get(path, { headers });
    const snapshot = await listed.json();
    expect(snapshot.types).toContainEqual(
      expect.objectContaining({ id: custom.id, templateRepository: null }),
    );
    expect(snapshot.deliveries).toHaveLength(2);
    expect(
      (
        await request.post(path, {
          headers,
          data: { typeId: custom.id, specialty: 'web' },
        })
      ).status(),
    ).toBe(404);
    expect(
      (await request.delete(path + '/' + extra.id, { headers })).ok(),
    ).toBeTruthy();
    expect(
      (
        await request.delete(
          '/api/tickets/' + other + '/technical-deliveries/' + stored.id,
          { headers },
        )
      ).status(),
    ).toBe(404);
    const login = await request.post('/api/auth/login', {
      data: { email, password: 'Password123!' },
    });
    const session = await login.json();
    const auth = {
      Authorization: 'Bearer ' + (session.access_token ?? session.accessToken),
    };
    expect((await request.get(path, { headers: auth })).status()).toBe(403);
    if (offline)
      expect(
        (
          await request.post(path + '/' + stored.id + '/destination', {
            headers: auth,
            data: {},
          })
        ).status(),
      ).toBe(403);
    expect(
      (
        await request.post('/api/development-types', {
          headers: auth,
          data: { name: 'Cliente', prefix: 'cli-test' },
        })
      ).status(),
    ).toBe(403);
    if (offline) await page.reload();
    await page.getByRole('button', { name: /Remover entrega/ }).click();
    await dialog.getByRole('button', { name: 'Remover', exact: true }).click();
    await expect(repositoryLabel).toHaveCount(0);
    expect(
      await prisma.ticketTechnicalDelivery.count({ where: { ticketId: id } }),
    ).toBe(0);
    expect(
      (await request.patch(client, { headers, data: { acronym: null } })).ok(),
    ).toBeTruthy();
    expect(
      (
        await prisma.organization.findUniqueOrThrow({
          where: { id: organizationId },
        })
      ).acronym,
    ).toBeNull();
  } finally {
    await prisma.permissionGroup.deleteMany({ where: { id: desk } });
    await prisma.repositoryReservation.deleteMany({
      where: { organizationId },
    });
    await prisma.repositoryPreview.deleteMany({ where: { organizationId } });
    await prisma.ticket.deleteMany({ where: { id: { in: [id, other] } } });
    await prisma.developmentType.deleteMany({
      where: {
        prefix:
          process.env['E2E_DESTINATIONS_OFFLINE'] === 'true'
            ? 'teste-acoffline'
            : 'teste-ac' + organizationId.slice(0, 8),
      },
    });
    await prisma.serviceDesk.deleteMany({ where: { id: desk } });
    await prisma.user.deleteMany({ where: { id: requester } });
    await prisma.organization.deleteMany({
      where: { id: { in: [organizationId, second] } },
    });
    await prisma.$disconnect();
  }
});
