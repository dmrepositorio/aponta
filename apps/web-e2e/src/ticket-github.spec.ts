import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { loginAsSeededUser } from './support/seeded-login';

test('GitHub mantém o vínculo por chamado, bloqueia cliente e desvincula só no Aponta', async ({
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
  } finally {
    await prisma.ticket.deleteMany({ where: { id: { in: [id, other] } } });
    await prisma.serviceDesk.deleteMany({ where: { id: desk } });
    await prisma.user.deleteMany({ where: { id: requester } });
    await prisma.$disconnect();
  }
});
