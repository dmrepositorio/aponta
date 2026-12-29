import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { technicalTicket } from './support/technical-ticket';

function runReminders(at: number) {
  execFileSync(
    process.execPath,
    [
      '-r',
      'ts-node/register/transpile-only',
      'scripts/e2e_technical_reminders.ts',
      new Date(at).toISOString(),
    ],
    {
      cwd: resolve(__dirname, '../../..'),
      env: {
        ...process.env,
        TS_NODE_PROJECT: 'apps/api/tsconfig.app.json',
        ...(process.env['E2E_RBAC_PERMISSION_ONLY'] === '1'
          ? { FEATURE_RBAC_PERMISSION_ONLY: 'true' }
          : {}),
      },
      timeout: 30000,
    },
  );
}

if (process.env['FEATURE_TECHNICAL_ESTIMATES'] === 'true') {
  test('avisos no sino respeitam agenda vigente e não se repetem ou escalam após início', async ({
    page,
    request,
  }, info) => {
    test.setTimeout(90000);
    const f = await technicalTicket();
    const started = await technicalTicket();
    try {
      const hour = 3600000;
      const end = f.appointment.endTime.getTime() + hour;
      for (const fixture of [f, started]) {
        await f.db.appointment.update({
          where: { id: fixture.appointment.id },
          data: { endTime: new Date(end) },
        });
      }
      const count = (userId: string) =>
        f.db.notification.count({
          where: { userId, type: 'WORKLOG_FIRST_MISSING' },
        });
      runReminders(end + 4 * hour - 60000);
      expect(await count(f.agent.id)).toBe(0);
      runReminders(end + 4 * hour);
      expect(await count(f.agent.id)).toBe(1);
      expect(await count(started.agent.id)).toBe(1);
      expect(await count(f.deskManager.id)).toBe(0);
      await f.open(page);
      await page.getByRole('button', { name: /Notificações/ }).click();
      await expect(
        page.getByText('Apontamento pendente · ' + f.ticket.protocol),
      ).toBeVisible();
      await page.screenshot({
        path: info.outputPath('aviso.png'),
        fullPage: true,
      });
      const url = '/api/tickets/' + started.ticket.id;
      const headers = started.agent.headers;
      expect(
        (
          await request.post(url + '/technical-estimate', {
            headers,
            data: { minutes: 480 },
          })
        ).status(),
      ).toBe(201);
      expect(
        (
          await request.post(url + '/pre-appointments', {
            headers,
            data: { contractId: started.contract.id },
          })
        ).status(),
      ).toBe(201);
      runReminders(end + 8 * hour);
      expect(await count(f.agent.id)).toBe(1);
      expect(await count(f.deskManager.id)).toBe(1);
      expect(await count(started.deskManager.id)).toBe(0);
      expect(await count(f.limited.id)).toBe(0);
    } finally {
      await started.dispose();
      await f.dispose();
    }
  });
}
