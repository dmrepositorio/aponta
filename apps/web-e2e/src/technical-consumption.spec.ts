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
}
