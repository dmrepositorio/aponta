import { test, expect } from '@playwright/test';
import { technicalTicket } from './support/technical-ticket';
import { fixtureRecord } from './support/commercial-opening';

if (process.env['FEATURE_TECHNICAL_ESTIMATES'] === 'true') {
  test('horas simultâneas, estorno único e novo lançamento sem prorrogar', async ({
    request,
    page,
  }, info) => {
    const f = await technicalTicket();
    try {
      const ticketId = f.ticket.id;
      const url = '/api/tickets/' + ticketId;
      const headers = f.agent.headers;
      const estimate = url + '/technical-estimate';
      const startTime = new Date(Date.now() - 7200000);
      const booking = {
        ticketId,
        startTime,
        endTime: f.appointment.endTime,
        title: f.ticket.title,
      };
      await f.db.appointment.update({
        where: { id: f.appointment.id },
        data: { startTime },
      });
      await f.db.appointment.create(
        fixtureRecord({ ...booking, userId: f.limited.id }),
      );
      expect(
        (
          await request.post(estimate, { headers, data: { minutes: 480 } })
        ).status(),
      ).toBe(201);
      async function post(
        actor: typeof f.agent,
        minutes: number,
        start = startTime,
      ) {
        const response = await request.post(url + '/worklogs', {
          headers: actor.headers,
          data: {
            startTime: start,
            endTime: new Date(start.getTime() + minutes * 60000),
            description: 'Revisão de rede',
            contractId: f.contract.id,
          },
        });
        expect(response.status(), await response.text()).toBe(201);
        return (await response.json()).id;
      }
      async function verify(consumedMinutes: number) {
        const response = await request.get(estimate, { headers });
        expect(await response.json()).toMatchObject({
          consumedMinutes,
          pendingMinutes: 0,
          startedAt: startTime.toISOString(),
          resolveDeadline: new Date(
            startTime.getTime() + 8 * 3600000,
          ).toISOString(),
        });
      }
      const [first, second] = await Promise.all([
        post(f.agent, 120),
        post(f.limited, 60),
      ]);
      await verify(180);
      await page.setViewportSize({ width: 1440, height: 900 });
      await f.open(page);
      const panel = page.getByTestId('technical-estimate');
      await expect(panel).toContainText('37,5%');
      await expect(panel).toContainText('Saldo de 5h');
      await page.screenshot({
        path: info.outputPath('simultaneo.png'),
        fullPage: true,
      });
      const table = page.getByRole('table', {
        name: 'Apontamentos do chamado',
      });
      const mine = page.getByTestId('worklog-item-' + first);
      await expect.soft(mine).toContainText('Ana Costa', { timeout: 1200 });
      await expect
        .soft(page.getByTestId('worklog-item-' + second))
        .toContainText('Bruno Lima', { timeout: 1200 });
      await expect.soft(mine.locator('time')).toHaveCount(2, { timeout: 1200 });
      const more = table.getByRole('button', {
        name: 'Mais opções de ordenação',
      });
      await expect(more).toBeHidden();
      await page.setViewportSize({ width: 390, height: 900 });
      await expect(more).toBeVisible();
      await expect(table.getByTestId('worklog-sort-author-btn')).toBeHidden();
      const headersMobile = table.getByRole('columnheader');
      await expect.soft(headersMobile).toHaveCount(8, { timeout: 1500 });
      await expect
        .soft(headersMobile.nth(2))
        .toHaveAccessibleName('Data e horário', { timeout: 1500 });
      await expect
        .soft(headersMobile.nth(5))
        .toHaveAccessibleName('Deslocamento', { timeout: 1500 });
      await more.press('Enter');
      await expect
        .soft(table.getByTestId('worklog-sort-author-btn'))
        .toBeFocused({ timeout: 1500 });
      await page.keyboard.press('Tab');
      await expect
        .soft(table.getByTestId('worklog-sort-day-btn'))
        .toBeFocused({ timeout: 1500 });
      await page.keyboard.press('Escape');
      await expect.soft(more).toBeFocused({ timeout: 1500 });
      await expect
        .soft(more)
        .toHaveAttribute('aria-expanded', 'false', { timeout: 1500 });
      await more.click();
      await table.getByTestId('worklog-sort-author-btn').click();
      await expect(table.locator('th[aria-sort]')).toHaveAttribute(
        'aria-sort',
        'ascending',
      );
      await more.click();
      await page.screenshot({
        path: info.outputPath('historico-celular.png'),
        fullPage: true,
      });
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await table.evaluate(
            (el) => el.scrollWidth <= el.parentElement!.clientWidth,
          ),
        ).toBe(true);
      }
      const cancel = (id: string, actor = f.agent) =>
        request.delete(url + '/worklogs/' + id, { headers: actor.headers });
      expect((await cancel(first)).ok()).toBeTruthy();
      await cancel(first);
      await verify(60);
      await page.reload();
      await expect(panel).toContainText('12,5%');
      expect(
        await f.db.ticketAudit.count({
          where: { ticketId, action: 'WORKLOG_CANCELLED', prevVal: first },
        }),
      ).toBe(1);
      expect((await cancel(second, f.limited)).ok()).toBeTruthy();
      await verify(0);
      await post(f.agent, 15, new Date(startTime.getTime() + 3600000));
      await verify(15);

      // O dia selecionado altera só o histórico, mesmo ao ultrapassar a estimativa.
      const previousDay = (days: number) =>
        new Date(startTime.getTime() - days * 86400000);
      await post(f.agent, 465, previousDay(1));
      await verify(480);
      await page.reload();
      await expect(panel).toContainText('Saldo de 0 min');
      await post(f.agent, 60, previousDay(2));
      await verify(540);
      await page.reload();
      await expect(panel).toContainText('112,5%');
      const days = page.getByRole('group', { name: 'Dias do histórico' });
      await expect(days.getByRole('textbox')).toHaveCount(2);
      expect(
        await days.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      const dayLabel = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
      }).format(previousDay(1));
      await days.getByLabel('Início', { exact: true }).fill(dayLabel);
      await days.getByLabel('Fim', { exact: true }).fill(dayLabel);
      await expect(page.getByTestId('worklog-footer-hours')).toHaveText(
        '7h 45m',
      );
      await expect(panel).toContainText('Excedente de 1h');
    } finally {
      await f.dispose();
    }
  });
  test('converter o cronômetro registra o período uma só vez e preserva o prazo', async ({
    request,
  }) => {
    const f = await technicalTicket();
    try {
      await f.grant('EDIT_WORKLOG_START_TIME', f.agent);
      const url = '/api/tickets/' + f.ticket.id;
      const headers = f.agent.headers;
      const estimate = url + '/technical-estimate';
      expect(
        (
          await request.post(estimate, { headers, data: { minutes: 480 } })
        ).status(),
      ).toBe(201);
      const beginning = new Date(Date.now() - 1800000);
      const contractId = f.contract.id;
      const play = await request.post(url + '/pre-appointments', {
        headers,
        data: { beginning, contractId },
      });
      expect(play.status(), await play.text()).toBe(201);
      const pre = await play.json();
      expect(pre.beginning).toBe(beginning.toISOString());
      const read = async () =>
        (await request.get(estimate, { headers })).json();
      const before = await read();
      expect(before.startedAt).toBe(pre.beginning);
      const stop = await request.patch(url + '/pre-appointments/' + pre.id, {
        headers,
        data: { ending: new Date(beginning.getTime() + 900000) },
      });
      expect(stop.status(), await stop.text()).toBe(200);
      const endTime = (await stop.json()).ending;
      const convert = () =>
        request.post(url + '/worklogs', {
          headers,
          data: {
            description: 'Configuração do roteador',
            startTime: pre.beginning,
            endTime,
            preAppointmentId: pre.id,
            contractId,
          },
        });
      const saved = await convert();
      expect(saved.status(), await saved.text()).toBe(201);
      expect((await convert()).status()).toBe(400);
      expect(await read()).toMatchObject({
        consumedMinutes: 15,
        pendingMinutes: 0,
        startedAt: before.startedAt,
        resolveDeadline: before.resolveDeadline,
      });
    } finally {
      await f.dispose();
    }
  });
  test('o cabeçalho controla apenas o cronômetro do consultor conectado', async ({
    browser,
    page,
    request,
  }, info) => {
    const f = await technicalTicket();
    const colleague = await browser.newPage();
    try {
      const ticketId = f.ticket.id;
      const url = '/api/tickets/' + ticketId;
      const headers = f.agent.headers;
      await f.db.appointment.create(
        fixtureRecord({
          ticketId,
          userId: f.limited.id,
          title: f.ticket.title,
          startTime: f.appointment.startTime,
          endTime: f.appointment.endTime,
        }),
      );
      expect(
        (
          await request.post(url + '/technical-estimate', {
            headers,
            data: { minutes: 480 },
          })
        ).status(),
      ).toBe(201);
      await f.open(page);
      await page.getByTestId('ticket-header-play-btn').click();
      const pause = (view: typeof page) =>
        view
          .getByTestId('ticket-header-timer')
          .getByRole('button', { name: /Pausar/ });
      await expect(pause(page)).toBeVisible();
      const first = await f.db.ticket.findUniqueOrThrow({
        where: { id: ticketId },
      });
      const change = await request.patch(url, {
        headers,
        data: { priority: 'LOW' },
      });
      expect(change.status(), await change.text()).toBe(200);
      await f.open(colleague, f.limited);
      await expect(colleague.getByTestId('technical-estimate')).toContainText(
        'Saldo de 8h',
      );
      await colleague
        .getByTestId('ticket-header-play-btn')
        .click({ timeout: 5000 });
      await pause(colleague).click();
      await expect(
        colleague
          .getByTestId('ticket-header-timer')
          .getByRole('button', { name: /Retomar/ }),
      ).toBeVisible();
      await page.reload();
      await expect(pause(page)).toBeVisible();
      const running = await f.db.preAppointment.findMany({
        where: { ticketId, ending: null },
      });
      expect(running).toHaveLength(2);
      expect(
        running.find((item) => item.authorId === f.agent.id)?.pausedAt,
      ).toBeNull();
      expect(
        running.find((item) => item.authorId === f.limited.id)?.pausedAt,
      ).toBeInstanceOf(Date);
      expect(first.resolveDeadline).toBeInstanceOf(Date);
      expect(
        await f.db.ticket.findUniqueOrThrow({ where: { id: ticketId } }),
      ).toMatchObject({
        priority: 'LOW',
        resolveDeadline: first.resolveDeadline,
      });
      await page.screenshot({
        path: info.outputPath('dupla.png'),
        fullPage: true,
      });
    } finally {
      await colleague.close();
      await f.dispose();
    }
  });
}
