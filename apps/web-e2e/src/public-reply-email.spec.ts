import { test, expect } from '@playwright/test';
import { randomInt } from 'node:crypto';
import { readdir, readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { simpleParser } from 'mailparser';
import { commercialOpening, fixtureRecord } from './support/commercial-opening';

test('UT-ATE-05 · publicar a resposta da equipe com Ctrl+Enter', async ({
  page,
  context,
}) => {
  test.setTimeout(135000);
  const directory = process.env['E2E_MAIL_DIRECTORY'];
  const f = await commercialOpening();
  try {
    const client = f.clients[0];
    await f.db.serviceDeskTicketSection.create(
      fixtureRecord({ serviceDeskId: f.assigned.id, key: 'COMMUNICATION' }),
    );
    const ticket = await f.db.ticket.create(
      fixtureRecord({
        protocol: 'AP-2026-' + randomInt(10000000, 99999999),
        title: 'Impressora sem conexão',
        description: 'Fila de impressão parada',
        requesterId: client.id,
        agentId: f.agent.id,
        commercialOrganizationId: f.customer.id,
        serviceDeskId: f.assigned.id,
        status: 'PENDING_CUSTOMER',
      }),
    );
    const where = { ticketId: ticket.id };
    const endpoint = '/tickets/' + ticket.id + '?tab=comunicacao';
    try {
      await page.goto('/login');
      await page.fill('[name="email"]', f.agent.email);
      await page.fill('[name="password"]', f.password);
      await page.click('button[type=submit]');
      await expect(page).toHaveURL('/');
      await page.goto(endpoint);
      const panel = page.getByTestId('tab-panel-comunicacao');
      const input = panel.locator('#comment-content');
      await input.press('Control+Enter');
      await expect(panel.getByText('Comentário é obrigatório')).toBeVisible();
      expect(await f.db.comment.count({ where })).toBe(0);
      const internal = 'Diagnóstico exclusivo da equipe';
      await panel.getByText('Nota interna', { exact: true }).click();
      await input.fill(internal);
      await input.press('Control+Enter');
      await expect(panel.getByText(internal, { exact: true })).toBeVisible();
      if (await panel.locator('form[data-internal=true]').count())
        await panel.getByText('Nota interna', { exact: true }).first().click();
      const body =
        'Restabelecemos a conexão da impressora com a rede. Você pode imprimir uma página de teste?';
      await input.fill(body);
      await input.press('Control+Enter');
      await expect(panel.getByText(body, { exact: true })).toBeVisible();
      await expect(
        panel.getByText('Equipe', { exact: true }).first(),
      ).toBeVisible();
      expect(
        await f.db.comment.count({ where: { ...where, isInternal: false } }),
      ).toBe(1);

      // O comando dedicado sobe servidores de captura em loopback. Na suíte comum
      // validamos o formulário e não dependemos de uma caixa externa.
      if (!directory) return;
      const files = async () =>
        (await readdir(directory)).filter((name) => name.endsWith('.json'));
      await expect.poll(async () => (await files()).length).toBe(1);
      const readCapture = async (name: string) => {
        const capture = JSON.parse(
          await readFile(join(directory, name), 'utf8'),
        );
        return {
          recipient: capture.recipient,
          mail: await simpleParser(capture.source),
        };
      };
      const [first] = await files();
      const { recipient, mail } = await readCapture(first);
      expect(recipient).toBe(client.email);
      expect(mail.subject).toBe(
        '[Aponta] Nova resposta no chamado ' + ticket.protocol,
      );
      expect(mail.text).toContain(body);
      expect(mail.html).toContain(body);
      expect(mail.replyTo?.value[0]?.address).toBe('suporte@example.invalid');
      expect(mail.attachments).toHaveLength(1);
      expect(mail.attachments[0].cid).toBe('marca@aponta');
      const officialLogo = await readFile(
        join(__dirname, '../../web/public/aponta-verde.png'),
      );
      expect(mail.attachments[0].content.equals(officialLogo)).toBe(true);
      expect(
        mail.attachments.every(
          (a) =>
            a.contentDisposition === 'inline' && a.contentType === 'image/png',
        ),
      ).toBeTruthy();
      for (const part of [mail.html, mail.text]) {
        expect(part).not.toContain(internal);
        expect(part).not.toContain(f.agent.email);
        expect(part).not.toContain('Ana Costa');
        expect(part).toContain(endpoint);
        expect(part).toContain('Responder');
        expect(part).not.toMatch(/mantenha|no assunto/i);
      }
      const preview = await context.newPage();
      await preview.route('**/*', (route) => route.abort());
      await preview.setContent(mail.html || '');
      await expect(
        preview.getByRole('link', { name: 'Ver chamado' }),
      ).toHaveAttribute('href', new URL(endpoint, page.url()).href);
      for (const width of [800, 390, 320]) {
        await preview.setViewportSize({ width, height: 600 });
        expect(
          await preview.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        const symbol = preview.locator('img');
        await symbol.evaluate((img: HTMLImageElement) => img.decode());
        const symbolBox = await symbol.boundingBox();
        const wordBox = await preview
          .getByText('Aponta', { exact: true })
          .boundingBox();
        expect(wordBox!.x).toBeGreaterThanOrEqual(
          symbolBox!.x + symbolBox!.width,
        );
        expect(
          Math.abs(
            wordBox!.y +
              wordBox!.height / 2 -
              symbolBox!.y -
              symbolBox!.height / 2,
          ),
        ).toBeLessThan(2);
        await preview.screenshot({
          path: test.info().outputPath('email-' + width + '.png'),
          fullPage: true,
        });
      }
      await preview.close();
      const reply = 'A página foi impressa. Obrigado!';
      const unauthorized = await f.actor('CLIENT', f.origin.id);
      expect(mail.messageId).toMatch(/^<aponta\.reply\./);
      const replies = [unauthorized.email, client.email].map((from, i) => ({
        uid: 101 + i,
        seen: false,
        source: [
          'From: ' + from,
          'To: ' + mail.replyTo?.value[0]?.address,
          'Subject: Teste concluido',
          'In-Reply-To: ' + mail.messageId,
          'References: ' + mail.messageId,
          'Content-Type: text/plain; charset=UTF-8',
          '',
          reply,
          '',
          '> ' + mail.text,
        ].join('\r\n'),
      }));
      await writeFile(join(directory, 'draft'), JSON.stringify(replies));
      await rename(join(directory, 'draft'), join(directory, 'inbox'));
      await expect
        .poll(async () => (await files()).length, {
          timeout: 80000,
          intervals: [1000],
        })
        .toBe(2);
      const second = (await files()).find((name) => name !== first);
      expect((await readCapture(second!)).recipient).toBe(f.agent.email);
      const inbound = await f.db.comment.findMany({
        where: { ...where, authorId: client.id },
      });
      expect(inbound).toMatchObject([{ content: reply, isInternal: false }]);
      expect(await f.db.comment.count({ where })).toBe(3);
      await page.reload();
      await expect(panel.getByText(reply, { exact: true })).toBeVisible();
      expect(await files()).toHaveLength(2);
    } finally {
      await f.db.comment.deleteMany({ where });
    }
  } finally {
    await f.dispose();
  }
});
