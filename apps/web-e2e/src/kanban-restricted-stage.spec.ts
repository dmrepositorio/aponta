import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { loginAsSeededUser } from './support/seeded-login';

test('Kanban avisa ao soltar em estágio restrito e mantém o cartão na origem', async ({
  page,
}) => {
  const connectionString = process.env['DATABASE_URL'];
  test.skip(
    process.env['E2E_TESTING'] !== 'true' || !connectionString,
    'Requer banco isolado',
  );
  expect(['127.0.0.1', 'localhost']).toContain(
    new URL(connectionString!).hostname,
  );
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const deskId = randomUUID();
  const entry = randomUUID();
  const allowed = randomUUID();
  const ticketId = randomUUID();
  const title = 'Revisar transição ' + ticketId;
  try {
    const agent = await db.user.findUniqueOrThrow({
      where: { email: 'agent@aponta.com' },
    });
    await db.serviceDesk.create({
      data: {
        id: deskId,
        name: 'Mesa ' + deskId,
        agents: { connect: { id: agent.id } },
      },
    });
    await db.ticketStage.createMany({
      data: [
        {
          serviceDeskId: deskId,
          id: entry,
          name: 'Entrada Tic',
          position: 0,
          isInitial: true,
        },
        { serviceDeskId: deskId, name: 'Etapa restrita', position: 1 },
        {
          serviceDeskId: deskId,
          id: allowed,
          name: 'Em atendimento',
          position: 2,
        },
        ...Array.from({ length: 5 }, (_, index) => ({
          serviceDeskId: deskId,
          name: 'Etapa ' + (index + 4),
          position: index + 3,
        })),
      ],
    });
    await db.ticketStageTransition.create({
      data: { fromStageId: entry, toStageId: allowed },
    });
    await db.ticket.create({
      data: {
        id: ticketId,
        protocol: 'E2E-' + ticketId,
        title,
        description: 'Teste de transição',
        requesterId: agent.id,
        agentId: agent.id,
        serviceDeskId: deskId,
        stageId: entry,
      },
    });
    await loginAsSeededUser(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/tickets?view=kanban&serviceDeskId=' + deskId);
    const column = (name: string) =>
      page
        .getByTestId('kanban-column')
        .filter({ has: page.getByRole('heading', { name, exact: true }) });
    const origin = column('Entrada Tic');
    const restricted = column('Etapa restrita');
    const card = origin.getByText(title, { exact: true });
    await expect(card).toBeVisible();
    const allowedTarget = column('Em atendimento');
    const beforeDrag = await allowedTarget.boundingBox();
    const originBox = await origin.boundingBox();
    if (!beforeDrag || !originBox) throw new Error('Colunas ausentes');
    expect(beforeDrag.width).toBeLessThan(originBox.width);
    const changes: string[] = [];
    page.on('request', (req) => {
      if (
        req.method() === 'PATCH' &&
        req.url().includes('/tickets/' + ticketId)
      )
        changes.push(req.method());
    });
    // O DnD real não informa o destino quando a coluna está desabilitada.
    await card.hover();
    await page.mouse.down();
    const target = await restricted.boundingBox();
    if (!target) throw new Error('Etapa restrita ausente');
    await page.mouse.move(target.x + 90, target.y + 125, { steps: 24 });
    await expect(restricted).toHaveCSS('opacity', '0.5');
    await expect(column('Em atendimento')).toHaveCSS('opacity', '1');
    expect(await allowedTarget.boundingBox()).toEqual(beforeDrag);
    expect(await restricted.boundingBox()).toEqual(target);
    await page.mouse.up();
    const warning = page.getByText(
      'Transição de estágio não permitida para este chamado.',
      { exact: true },
    );
    await expect(warning).toBeVisible();
    await expect(card).toBeVisible();
    // A mesma resposta sem destino fora do quadro não é uma recusa.
    await page
      .getByRole('alert')
      .filter({ has: warning })
      .getByRole('button', { name: 'Fechar' })
      .click();
    await card.hover();
    await page.mouse.down();
    await page.mouse.move(5, 5, { steps: 24 });
    await expect(restricted).toHaveCSS('opacity', '0.5');
    await page.mouse.up();
    await expect(restricted).toHaveCSS('opacity', '1');
    await expect(warning).not.toBeVisible();
    await expect(card).toBeVisible();
    expect(changes).toEqual([]);
    expect(
      (await db.ticket.findUniqueOrThrow({ where: { id: ticketId } })).stageId,
    ).toBe(entry);

    // O último cartão de Entrada vira o primeiro do destino, só após soltar.
    await card.hover();
    await page.mouse.down();
    await page.mouse.move(beforeDrag.x + 90, beforeDrag.y + 130, { steps: 32 });
    await expect(restricted).toHaveCSS('opacity', '0.5');
    expect(await allowedTarget.boundingBox()).toEqual(beforeDrag);
    await page.mouse.up();
    await expect(allowedTarget.getByText(title, { exact: true })).toBeVisible();
    await expect
      .poll(async () => (await origin.boundingBox())?.width)
      .toBe(beforeDrag.width);
    expect((await allowedTarget.boundingBox())?.width).toBe(originBox.width);
  } finally {
    await db.ticketAudit.deleteMany({ where: { ticketId } });
    await db.ticket.deleteMany({ where: { id: ticketId } });
    await db.ticketStageTransition.deleteMany({
      where: { fromStageId: entry },
    });
    await db.ticketStage.deleteMany({ where: { serviceDeskId: deskId } });
    await db.serviceDesk.deleteMany({ where: { id: deskId } });
    await db.$disconnect();
  }
});

test('Kanban reserva a largura maior para o status ocupado e respeita a abertura explícita', async ({
  page,
}) => {
  await loginAsSeededUser(page);
  await page.setViewportSize({ width: 1620, height: 900 });
  const preferences: Record<string, boolean> = {
    PENDING_CUSTOMER: true,
    PENDING_APPROVAL: true,
    ON_HOLD: true,
    PENDING_SANKHYA: true,
  };
  const writes: string[] = [];
  await page.route('**/me/screen-preferences/tickets-kanban', (route) => {
    const method = route.request().method();
    if (method !== 'GET') writes.push(method);
    return route.fulfill({
      json: { groupBy: 'status', collapsed: preferences },
    });
  });
  await page.route('**/api/tickets?**', (route) => {
    const tickets = Array.from({ length: 4 }, (_, index) => ({
      id: 'chamado-' + index,
      title: 'Revisar atendimento ' + index,
      protocol: 'DEMO-' + index,
      status: index === 3 ? 'PENDING_SANKHYA' : 'ESCALATED',
      priority: 'HIGH',
      createdAt: '2026-01-01T00:00:00Z',
    }));
    return route.fulfill({ json: { data: tickets, total: 4 } });
  });
  await page.goto('/tickets?view=kanban');
  const width = (name: string) =>
    page
      .getByTestId('kanban-column')
      .filter({ has: page.getByRole('heading', { name, exact: true }) })
      .evaluate((column) => column.getBoundingClientRect().width);
  await expect(page.getByText('Revisar atendimento 0')).toBeVisible();
  const occupied = await width('Escalonado');
  expect(await width('Aberto')).toBeLessThan(occupied);
  expect(await width('Em Andamento')).toBeLessThan(occupied);
  expect(occupied).toBeLessThanOrEqual(440);
  preferences.OPEN = false;
  await page.reload();
  await expect(page.getByText('Revisar atendimento 0')).toBeVisible();
  expect(await width('Aberto')).toBeGreaterThan(await width('Em Andamento'));
  expect(writes).toEqual([]);
});
