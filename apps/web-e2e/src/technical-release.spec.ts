import { expect, test } from '@playwright/test';
import { technicalTicket } from './support/technical-ticket';

const hour = 3_600_000;

function brasilia(instant: Date) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(instant)
    .replace(',', '');
}

if (process.env['FEATURE_TECHNICAL_ESTIMATES'] === 'true') {
  for (const approve of [true, false]) {
    const action = approve ? 'Liberar' : 'Negar';
    test(`${action} lançamento após 10h de atraso preserva a gravação e reconcilia prazo e saldo`, async ({
      request,
      browser,
      page,
    }, info) => {
      test.setTimeout(60_000);
      const f = await technicalTicket();
      const manager = await browser.newPage({
        viewport: { width: 1440, height: 950 },
      });
      manager.setDefaultTimeout(10000);
      try {
        const outsider = await f.actor('AGENT_MASTER', f.origin.id);
        const otherClient = await f.actor('CLIENT_MASTER', f.origin.id);
        await f.db.serviceDesk.update({
          where: { id: f.assigned.id },
          data: { listedGroupsOnly: true },
        });
        await f.grant(
          'APPROVE_WORKLOG_ENTRY',
          f.deskManager,
          f.agent,
          outsider,
          otherClient,
        );
        const now = Date.now();
        const startTime = new Date(now - 12 * hour);
        const endTime = new Date(now - 10 * hour);
        const responseDeadline = new Date(now + hour);
        const deskDeadline = new Date(now + 24 * hour);
        const ticketId = f.ticket.id;
        const where = { id: ticketId };
        const headers = f.agent.headers;
        const ticketUrl = '/api/tickets/' + ticketId;
        const estimateUrl = ticketUrl + '/technical-estimate';
        const readEstimate = async () => {
          const response = await request.get(estimateUrl, { headers });
          expect(response.status()).toBe(200);
          return response.json();
        };
        await f.db.ticket.update({
          where,
          data: { responseDeadline, resolveDeadline: deskDeadline },
        });
        await f.db.appointment.update({
          where: { id: f.appointment.id },
          data: { startTime, endTime },
        });
        const estimate = await request.post(estimateUrl, {
          headers,
          data: { minutes: 480 },
        });
        expect(estimate.status(), await estimate.text()).toBe(201);
        const save = await request.post(ticketUrl + '/worklogs', {
          headers,
          data: {
            startTime,
            endTime,
            contractId: f.contract.id,
            description: 'Revisão do acesso à rede',
          },
        });
        expect(save.status(), await save.text()).toBe(201);
        const { id } = await save.json();
        const readEntry = () =>
          f.db.worklog.findUniqueOrThrow({ where: { id } });
        const pending = await readEntry();
        expect(pending).toMatchObject({
          approvalStatus: 'PENDING',
          approvalType: 'LANCAMENTO',
          minutes: 120,
          startTime,
        });
        expect(pending.createdAt.getTime()).toBeGreaterThan(endTime.getTime());
        const decisionUrl = '/api/worklog-approvals/' + id;
        for (const actor of [outsider, otherClient]) {
          const auth = { headers: actor.headers };
          const listing = await request.get('/api/worklog-approvals', auth);
          expect(listing.status()).toBe(200);
          expect(await listing.json()).not.toContainEqual(
            expect.objectContaining({ id }),
          );
          expect([403, 404]).toContain(
            (await request.post(decisionUrl + '/approve', auth)).status(),
          );
          expect([403, 404]).toContain(
            (
              await request.post(estimateUrl + '/revisions', {
                ...auth,
                data: { minutes: 121, reason: 'Tentativa sem acesso' },
              })
            ).status(),
          );
        }
        expect(
          (await request.post(decisionUrl + '/approve', { headers })).status(),
        ).toBe(403);
        expect(await readEstimate()).toMatchObject({
          consumedMinutes: 120,
          pendingMinutes: 120,
          startedAt: null,
          resolveDeadline: deskDeadline.toISOString(),
        });
        await page.setViewportSize({ width: 390, height: 900 });
        await f.open(page);
        const panel = page.getByTestId('technical-estimate');
        await expect(panel).toContainText('25%');
        await expect(panel).toContainText('Saldo de 6h');
        await expect(panel).toContainText('2h de consumo provisório');
        await expect(panel).toContainText(brasilia(deskDeadline));
        await page.screenshot({
          path: info.outputPath('pendente.png'),
          fullPage: true,
        });

        await f.open(manager, f.deskManager);
        await manager.goto('/releases');
        await manager
          .getByRole('button', {
            name: new RegExp('Ver detalhes de .*' + f.ticket.protocol),
          })
          .click();
        const dialog = manager.getByRole('dialog');
        await expect(dialog).toContainText(f.ticket.protocol);
        await expect(dialog).toContainText(/agend/i);
        await expect(
          dialog.getByRole('heading', { name: f.ticket.title }),
        ).toBeVisible();
        await expect(dialog.getByRole('note')).toContainText(
          'Motivo da pendência',
        );
        if (approve) {
          await manager.setViewportSize({ width: 390, height: 900 });
          await expect
            .poll(async () => (await dialog.boundingBox())?.height)
            .toBeLessThan(900);
          await expect(dialog).toBeVisible();
          expect(
            await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
          ).toBe(true);
          await manager.screenshot({
            path: info.outputPath('decisao-celular.png'),
          });
          await manager.setViewportSize({ width: 1440, height: 950 });
        }
        const note = 'Horário não confirmado pelo cliente';
        if (!approve) {
          await dialog
            .getByRole('button', { name: 'Negar', exact: true })
            .click();
          await dialog
            .getByRole('button', { name: 'Confirmar negação' })
            .click();
          await expect(dialog).toContainText('Informe o motivo da negação');
          expect((await readEntry()).approvalStatus).toBe('PENDING');
          await dialog.getByLabel('Motivo da negação').fill(note);
          await expect(dialog).not.toContainText('Informe o motivo da negação');
        }
        await manager.screenshot({
          path: info.outputPath('decisao.png'),
          fullPage: true,
        });
        await dialog
          .getByRole('button', {
            name: approve ? 'Liberar' : 'Confirmar negação',
            exact: true,
          })
          .click();
        await expect(
          manager.getByText(
            approve ? 'Liberação concedida' : 'Liberação negada',
            { exact: true },
          ),
        ).toBeVisible();
        const deadline = approve
          ? new Date(startTime.getTime() + 8 * hour)
          : deskDeadline;
        expect(await readEntry()).toMatchObject({
          createdAt: pending.createdAt,
          startTime,
          approvalStatus: approve ? 'APPROVED' : 'REJECTED',
          approvalDecisionNote: approve ? null : note,
          approvalDecidedBy: f.deskManager.id,
          voidedAt: approve ? null : expect.any(Date),
        });
        expect(await f.db.worklog.count({ where: { ticketId } })).toBe(1);
        expect(await f.db.ticket.findUniqueOrThrow({ where })).toMatchObject({
          responseDeadline,
          resolveDeadline: deadline,
        });
        expect(await readEstimate()).toMatchObject({
          consumedMinutes: approve ? 120 : 0,
          pendingMinutes: 0,
          startedAt: approve ? startTime.toISOString() : null,
          resolveDeadline: deadline.toISOString(),
        });
        await page.reload();
        await expect(panel).toContainText(
          approve ? 'Saldo de 6h' : 'Saldo de 8h',
        );
        await expect(panel).toContainText(brasilia(deadline));
        await expect(panel).not.toContainText('provisório');
        await page.screenshot({
          path: info.outputPath('resultado.png'),
          fullPage: true,
        });
      } finally {
        await manager.close();
        await f.dispose();
      }
    });
  }
}
