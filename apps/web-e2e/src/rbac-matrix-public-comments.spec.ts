import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { commercialOpening, fixtureRecord } from './support/commercial-opening';

test('UT-ATE-07 · Cliente lê somente a conversa pública no próprio chamado', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  const f = await commercialOpening();
  const requester = f.clients[0];
  const client = { headers: requester.headers };
  const publicText = 'Acesso restabelecido. Pode testar novamente.';
  const privateText = 'Nota reservada para a equipe';
  try {
    await f.db.serviceDeskTicketSection.create(
      fixtureRecord({ serviceDeskId: f.assigned.id, key: 'COMMUNICATION' }),
    );
    const ticket = await f.db.ticket.create(
      fixtureRecord({
        protocol: 'TEST-' + randomUUID().slice(0, 8),
        title: 'Acesso à rede',
        description: 'Verificar conexão',
        requesterId: requester.id,
        agentId: f.agent.id,
        serviceDeskId: f.assigned.id,
        commercialOrganizationId: f.customer.id,
      }),
    );
    const root = '/api/tickets/' + ticket.id;
    const endpoint = root + '/comments';
    const where = { ticketId: ticket.id };
    const addComment = (
      content: string,
      isInternal: boolean,
      filename: string,
    ) =>
      f.db.comment.create(
        fixtureRecord({
          ...where,
          authorId: f.agent.id,
          content,
          isInternal,
          attachments: {
            create: {
              ...where,
              filename,
              originalName: filename,
              mimeType: 'text/plain',
              fileUrl: '/uploads/' + filename,
              uploaderId: f.agent.id,
            },
          },
        }),
      );
    try {
      expect((await request.get(endpoint)).status()).toBe(401);
      for (const org of [f.customer, f.origin]) {
        const other = await f.actor('CLIENT', org.id);
        const options = { headers: other.headers };
        const forbidden = await request.get(endpoint, options);
        const missing = await request.get(
          '/api/tickets/' + randomUUID() + '/comments',
          options,
        );
        expect(forbidden.status()).toBe(404);
        expect(missing.status()).toBe(404);
        expect(await forbidden.text()).not.toContain(ticket.title);
      }
      const getPublic = async () => {
        const response = await request.get(endpoint, client);
        expect(response.status()).toBe(200);
        return response.json();
      };
      expect(await getPublic()).toEqual([]);
      const note = await addComment(privateText, true, 'interno.txt');
      expect(await getPublic()).toEqual([]);
      await page.goto('/login');
      await page.fill('[name="email"]', requester.email);
      await page.fill('[name="password"]', f.password);
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL('/');
      await page.goto('/tickets/' + ticket.id);
      const ticketTabs = page
        .getByRole('tablist')
        .filter({ has: page.getByRole('tab', { name: 'Comunicação' }) });
      await expect(ticketTabs.getByRole('tab')).toHaveText([
        'Informações gerais',
        'Comunicação',
      ]);
      await ticketTabs.getByRole('tab', { name: 'Comunicação' }).click();
      const panel = page.getByTestId('tab-panel-comunicacao');
      await expect(panel.getByText('Nenhum comentário ainda.')).toBeVisible();
      await expect(page.locator('body')).not.toContainText('interno.txt');
      const reply = await addComment(publicText, false, 'publico.txt');
      const comments = await getPublic();
      expect(comments).toMatchObject([
        {
          id: reply.id,
          content: publicText,
          isInternal: false,
          author: { name: null, authorKind: 'TEAM' },
          attachments: [{ originalName: 'publico.txt' }],
        },
      ]);
      for (const secret of [
        privateText,
        note.id,
        'interno.txt',
        'Ana Costa',
        f.agent.email,
      ])
        expect(JSON.stringify(comments)).not.toContain(secret);
      const files = await request.get(root + '/attachments', client);
      expect(files.status()).toBe(200);
      expect(await files.json()).toMatchObject([
        { originalName: 'publico.txt' },
      ]);
      expect(await files.text()).not.toContain(f.agent.email);
      expect(await files.text()).not.toContain('Ana Costa');
      const staff = await request.get(root + '/attachments', {
        headers: f.agent.headers,
      });
      expect(staff.status()).toBe(200);
      expect(await staff.text()).toContain('interno.txt');
      const verify = async () => {
        await expect(
          panel.getByText(publicText, { exact: true }),
        ).toBeVisible();
        await expect(
          panel.getByRole('link', { name: 'publico.txt' }),
        ).toBeVisible();
        await expect(panel).not.toContainText('Ana Costa');
        await expect(panel).not.toContainText('Falha ao carregar');
        await expect(page.locator('body')).not.toContainText(privateText);
        await expect(page.locator('body')).not.toContainText('interno.txt');
      };
      await page.reload();
      await ticketTabs.getByRole('tab', { name: 'Comunicação' }).click();
      await verify();
      await page.reload();
      await ticketTabs.getByRole('tab', { name: 'Comunicação' }).click();
      await verify();
      expect(await f.db.comment.count({ where })).toBe(2);
    } finally {
      await f.db.ticketAttachment.deleteMany({ where });
      await f.db.comment.deleteMany({ where });
    }
  } finally {
    await f.dispose();
  }
});
