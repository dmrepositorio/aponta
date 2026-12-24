import { test, expect, type Page } from '@playwright/test';
import { loginAsSeededUser } from './support/seeded-login';

async function fillNewTicket(page: Page, title: string) {
  await page.goto('/tickets/new');
  await page.fill('#ticket-title', title);
  await page
    .locator('[data-testid="ticket-description"] [contenteditable="true"]')
    .fill('Teste de vínculo entre chamados.');
  await page
    .locator('#ticket-service-desk')
    .selectOption({ label: 'General Support' });
}

test('#918: atendente cria chamado com pai e o vínculo persiste após recarregar', async ({
  page,
}) => {
  await loginAsSeededUser(page);
  const parentTitle = 'Incidente principal ' + Date.now();
  const open = page.getByRole('button', { name: 'Abrir chamado' });
  await fillNewTicket(page, parentTitle);
  await open.click();
  await expect(page.getByRole('heading', { name: parentTitle })).toBeVisible();
  const parentUrl = page.url();
  const parentId = parentUrl.split('/').pop();

  await fillNewTicket(page, 'Filho de ' + parentTitle);
  await page.locator('#ticket-parent').fill(parentTitle);
  const option = page.getByRole('option').filter({ hasText: parentTitle });
  await option.click();
  const linking = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      response.url().endsWith('/parent'),
  );
  await open.click();
  const response = await linking;
  expect(response.status(), await response.text()).toBe(200);
  expect((await response.json()).parentTicketId).toBe(parentId);
  await expect(
    page.getByRole('heading', { name: 'Filho de ' + parentTitle }),
  ).toBeVisible();
  await expect(page.getByText(/não foi vinculado ao ticket pai/i)).toHaveCount(
    0,
  );
  const childUrl = page.url();
  await page.reload();
  await page.getByRole('link', { name: parentTitle, exact: true }).click();
  await expect(page).toHaveURL(parentUrl);
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Filho de ' + parentTitle })
    .getByRole('link')
    .click();
  await expect(page).toHaveURL(childUrl);
  await expect(
    page.getByRole('heading', { name: 'Filho de ' + parentTitle }),
  ).toBeVisible();
});
