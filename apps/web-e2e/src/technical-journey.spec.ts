import { test, expect } from '@playwright/test';
import { technicalTicket } from './support/technical-ticket';

const minute = 60_000;
const timeZone = 'America/Sao_Paulo';
const day = new Intl.DateTimeFormat('sv-SE', { timeZone });
const clock = new Intl.DateTimeFormat('pt-BR', {
  timeZone,
  timeStyle: 'short',
});

function manualPeriod(now: number) {
  // O formulário aceita um único dia. Evita cruzar a meia-noite durante a execução.
  const first = Math.floor(now / minute) * minute - 30 * minute;
  const start =
    day.format(first) === day.format(first + 15 * minute)
      ? first
      : first - 20 * minute;
  return { start: new Date(start), end: new Date(start + 15 * minute) };
}

if (process.env['FEATURE_TECHNICAL_ESTIMATES'] === 'true') {
  test('consultor estima, inicia, descarta o cronômetro e salva 15 minutos sem reiniciar o prazo', async ({
    page,
  }, info) => {
    test.setTimeout(60_000);
    const f = await technicalTicket();
    try {
      const ticketId = f.ticket.id;
      const period = manualPeriod(Date.now());
      expect(period.start.getTime()).toBeGreaterThan(
        f.appointment.startTime.getTime(),
      );
      expect(period.end.getTime()).toBeLessThan(
        f.appointment.endTime.getTime(),
      );
      await page.setViewportSize({ width: 1440, height: 950 });
      await f.open(page);

      const panel = page.getByTestId('technical-estimate');
      const play = page.getByTestId('ticket-header-play-btn');
      const header = page.getByTestId('ticket-header-timer');
      const capture = (file: string) =>
        page.screenshot({ path: info.outputPath(file), fullPage: true });
      await play.click();
      const estimate = page.getByRole('dialog', { name: 'Estimativa técnica' });
      await estimate.getByLabel('Horas', { exact: true }).fill('8');
      await estimate.getByRole('button', { name: 'Salvar estimativa' }).click();
      await expect(estimate).toBeHidden();
      await expect(panel).toContainText('Saldo de 8h');
      await expect(panel).toContainText('0%');
      await capture('01-estimativa.png');

      await play.click();
      const cancel = header.getByRole('button', {
        name: 'Cancelar cronômetro',
      });
      await expect(cancel).toBeVisible();
      const pre = await f.db.preAppointment.findFirstOrThrow({
        where: { ticketId },
      });
      const deadline = new Date(pre.beginning.getTime() + 480 * minute);
      const displayedDeadline =
        day.format(deadline).split('-').reverse().join('/') +
        ' ' +
        clock.format(deadline);
      await expect(panel).toContainText(displayedDeadline);
      await expect(panel).toContainText('Saldo de 8h');
      await capture('02-cronometro.png');
      await cancel.click();
      await page
        .getByRole('button', { name: 'Descartar', exact: true })
        .click();
      await expect(play).toBeVisible();
      await expect(panel).toContainText(displayedDeadline);
      await expect(panel).toContainText('Saldo de 8h');

      await page
        .getByRole('button', { name: 'Apontamento', exact: true })
        .click();
      const form = page.getByTestId('worklog-form');
      await form
        .getByTestId('worklog-day-input')
        .fill(day.format(period.start));
      await form
        .getByTestId('worklog-start-time-input')
        .fill(clock.format(period.start));
      await form
        .getByTestId('worklog-end-time-input')
        .fill(clock.format(period.end));
      await expect(form.getByTestId('worklog-computed-duration')).toHaveText(
        '15 min',
      );
      await form
        .getByLabel('Contrato aplicável', { exact: true })
        .and(page.locator('select'))
        .selectOption(f.contract.id);
      const description =
        'Revisei a conexão e confirmei o acesso com o solicitante.';
      await form
        .getByTestId('worklog-description-input')
        .locator('[contenteditable="true"]')
        .fill(description);
      await capture('03-lancamento.png');
      const save = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tickets/' + ticketId + '/worklogs') &&
          response.request().method() === 'POST',
      );
      await form.getByTestId('worklog-submit-button').click();
      const saved = await save;
      expect(saved.status(), await saved.text()).toBe(201);
      await expect(form).toBeHidden();

      const checkResult = async () => {
        await expect(panel).toContainText('Saldo de 7h 45m');
        await expect(panel).toContainText('3,1%');
        await expect(panel).toContainText(displayedDeadline);
        await expect(panel).not.toContainText('provisório');
        await expect(play).toBeVisible();
      };
      await checkResult();
      await page.reload();
      await checkResult();
      await capture('04-resultado.png');
      const entries = await f.db.worklog.findMany({ where: { ticketId } });
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        authorId: f.agent.id,
        minutes: 15,
        startTime: period.start,
        endTime: period.end,
        contractId: f.contract.id,
      });
      expect(
        await f.db.ticket.findUniqueOrThrow({ where: { id: ticketId } }),
      ).toMatchObject({
        resolveDeadline: deadline,
      });
    } finally {
      await f.dispose();
    }
  });
}
