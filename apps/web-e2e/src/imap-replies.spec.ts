import { test, expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { commercialOpening, fixtureRecord } from './support/commercial-opening';

test('UT-ATE-09 · respostas IMAP públicas aparecem uma vez para cliente e equipe', async ({
  browser,
  request,
}) => {
  test.setTimeout(90000);
  const f = await commercialOpening();
  const protocol = 'AP-2026-' + randomInt(10000000, 99999999);
  try {
    const outsider = await f.actor('CLIENT', f.origin.id);
    await f.db.serviceDeskTicketSection.create(
      fixtureRecord({ serviceDeskId: f.assigned.id, key: 'COMMUNICATION' }),
    );
    const ticket = await f.db.ticket.create(
      fixtureRecord({
        protocol,
        title: 'Retorno por e-mail',
        description: 'Teste de comunicação',
        serviceDeskId: f.assigned.id,
        agentId: f.agent.id,
        requesterId: f.clients[0].id,
        commercialOrganizationId: f.customer.id,
      }),
    );
    const where = { ticketId: ticket.id };
    // A matriz RBAC reserva a consulta à Comunicação para quem tem a chave explícita.
    const endpoint = '/api/tickets/' + ticket.id + '/comments';
    const denied = await request.get(endpoint, {
      headers: f.clients[0].headers,
    });
    expect(denied.status()).toBe(403);
    const access = await f.db.permissionGroup.create(
      fixtureRecord({
        name: 'Comunicação ' + protocol,
        permissions: ['VIEW_ADD_INTERNAL_COMMUNICATION'],
        userMembers: { create: [{ userId: f.clients[0].id }] },
      }),
    );
    try {
      for (const phase of ['start', 'retry']) {
        await promisify(execFile)(
          process.execPath,
          [
            resolve(__dirname, '../../../scripts/imap-replies.cjs'),
            ticket.id,
            outsider.id,
            phase,
          ],
          { timeout: 25000 },
        );
        expect(await f.db.comment.count({ where })).toBe(
          phase === 'start' ? 1 : 5,
        );
      }
      const expected = [
        'Primeira resposta',
        'Segunda resposta',
        'Concorrente',
        'Outra geração',
        'Outra conta',
      ];
      const comments = await f.db.comment.findMany({ where });
      expect(comments.map((c) => c.content).sort()).toEqual(
        [...expected].sort(),
      );
      expect(
        comments.every((c) => !c.isInternal && c.authorId === f.clients[0].id),
      ).toBe(true);
      for (const actor of [f.clients[0], f.agent]) {
        const response = await request.get(
          '/api/tickets/' + ticket.id + '/comments',
          { headers: actor.headers },
        );
        expect(response.status()).toBe(200);
        expect(await response.text()).not.toMatch(
          /deliveryKey|inboundMailReceipt|Texto antigo oculto|Acesso indevido/,
        );
        const page = await browser.newPage();
        try {
          await page.goto('/login');
          await page.fill('[name="email"]', actor.email);
          await page.fill('[name="password"]', f.password);
          await page.click('button[type="submit"]');
          await expect(page).toHaveURL('/');
          await page.goto('/tickets/' + ticket.id + '?tab=comunicacao');
          const panel = page.getByTestId('tab-panel-comunicacao');
          await expect(panel).toBeVisible();
          await page.reload();
          for (const text of expected)
            await expect(panel.getByText(text, { exact: true })).toBeVisible();
          await expect(panel).not.toContainText('Texto antigo oculto');
          await expect(panel).not.toContainText('Acesso indevido');
        } finally {
          await page.close();
        }
      }
    } finally {
      await f.db.permissionGroup.delete({ where: { id: access.id } });
      await f.db.comment.deleteMany({ where });
    }
  } finally {
    await f.dispose();
  }
});
