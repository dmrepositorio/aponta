import { test, expect } from '@playwright/test';
import { technicalTicket } from './support/technical-ticket';

test('um cronômetro por chamado, com pausa, retomada e persistência', async ({
  page,
}) => {
  const f = await technicalTicket();
  try {
    await page.setViewportSize({ width: 390, height: 900 });
    await f.open(page);
    const header = page.getByTestId('ticket-header-timer');
    await expect(header).toBeVisible();
    const panel = page.getByTestId('tab-panel-apontamentos');
    await expect(panel.getByRole('button', { name: /^Iniciar/ })).toHaveCount(
      0,
    );
    await page.getByTestId('ticket-header-play-btn').press('Enter');
    await header.getByRole('button', { name: /Pausar/ }).click();
    await expect(header.getByRole('button', { name: /Retomar/ })).toBeVisible();
    await page.reload();
    await page.getByRole('tab', { name: 'Informações gerais' }).click();
    await header.getByRole('button', { name: /Retomar/ }).click();
    await expect(header.getByRole('button', { name: /Pausar/ })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId('ticket-header-stop-btn').click();
    await expect(page.getByTestId('ticket-header-play-btn')).toBeVisible();
    const rows = await f.db.preAppointment.findMany({
      where: { ticketId: f.ticket.id },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].ending).not.toBeNull();
  } finally {
    await f.dispose();
  }
});
