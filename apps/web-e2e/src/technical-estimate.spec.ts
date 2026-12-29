import { test, expect } from '@playwright/test';
import { technicalTicket } from './support/technical-ticket';

if (process.env['FEATURE_TECHNICAL_ESTIMATES'] === 'true') {
  test('somente o responsável inicia a previsão uma vez, mesmo sob concorrência', async ({
    request,
  }) => {
    const f = await technicalTicket();
    try {
      const url = '/api/tickets/' + f.ticket.id;
      const estimate = url + '/technical-estimate';
      const headers = f.agent.headers;
      const minutes = 480;
      const start = await request.post(url + '/pre-appointments', {
        headers,
        data: { contractId: f.contract.id },
      });
      expect(start.status()).toBe(400);
      expect((await start.json()).message).toMatch(/estimativa/i);
      for (const other of [f.admin, f.limited, f.clients[0]]) {
        const denied = await request.post(estimate, {
          headers: other.headers,
          data: { minutes },
        });
        expect([403, 404]).toContain(denied.status());
      }
      const create = () =>
        request.post(estimate, { headers, data: { minutes } });
      const results = await Promise.all([create(), create()]);
      expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
      for (const actor of [f.admin, f.agent]) {
        const revise = await request.post(estimate + '/revisions', {
          headers: actor.headers,
          data: { minutes: 60, reason: 'Tentativa indevida' },
        });
        expect([403, 404]).toContain(revise.status());
      }
      await expect
        .poll(() =>
          f.db.technicalEstimateRevision.count({
            where: { ticketId: f.ticket.id },
          }),
        )
        .toBe(1);
      const read = await request.get(estimate, { headers });
      expect(await read.json()).toMatchObject({
        minutes,
        canCreate: false,
        canRevise: false,
      });
    } finally {
      await f.dispose();
    }
  });
  test('consultor estima no celular e gerente revisa com justificativa no desktop', async ({
    page,
    browser,
  }, info) => {
    test.setTimeout(60000);
    const f = await technicalTicket();
    const deskManager = await browser.newPage({
      viewport: { width: 1440, height: 950 },
    });
    try {
      await page.setViewportSize({ width: 390, height: 900 });
      await f.open(page);
      await page.getByTestId('ticket-header-play-btn').click();
      const form = page.getByRole('dialog');
      await form.getByLabel('Horas', { exact: true }).fill('8');
      await form.getByRole('button', { name: 'Salvar estimativa' }).click();
      await expect(form).toBeHidden();
      await expect(page.getByTestId('technical-estimate')).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Revisar estimativa' }),
      ).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390);
      await page.screenshot({
        path: info.outputPath('consultor.png'),
        fullPage: true,
      });
      await f.open(deskManager, f.deskManager);
      await deskManager
        .getByRole('button', { name: 'Revisar estimativa' })
        .click();
      const dialog = deskManager.getByRole('dialog');
      await dialog.getByLabel('Horas', { exact: true }).fill('9');
      await dialog
        .getByLabel('Justificativa')
        .fill('Incluída validação da rede');
      await dialog.getByRole('button', { name: 'Salvar revisão' }).click();
      await expect(dialog).toBeHidden();
      await page.reload();
      await page
        .getByText('Histórico da estimativa', { exact: false })
        .first()
        .click();
      await expect(
        page.getByText('Incluída validação da rede', { exact: false }),
      ).toBeVisible();
      expect(
        (
          await f.db.technicalEstimate.findUniqueOrThrow({
            where: { ticketId: f.ticket.id },
          })
        ).minutes,
      ).toBe(540);
      await deskManager.screenshot({
        path: info.outputPath('gerente.png'),
        fullPage: true,
      });
    } finally {
      await deskManager.close();
      await f.dispose();
    }
  });
}
