import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { commercialOpening } from './support/commercial-opening';

function linkedClients(page: Page) {
  return page.getByRole('list', { name: 'Clientes vinculados' });
}

async function openClients(page: Page, desk: string) {
  await page.goto('/service-desks');
  await page.getByRole('button', { name: desk, exact: true }).click();
  await page.getByRole('tab', { name: 'Clientes', exact: true }).click();
}

async function draftLink(
  page: Page,
  desk: string,
  original: string,
  client: string,
) {
  await openClients(page, desk);
  await expect(linkedClients(page).getByRole('listitem')).toHaveText([
    original,
  ]);
  await page.getByRole('button', { name: 'Editar cliente e SLA' }).click();
  await page.getByRole('combobox', { name: 'Adicionar cliente' }).click();
  await page.getByRole('option', { name: client, exact: true }).click();
  await expect(linkedClients(page)).toContainText(client);
}

async function saveClients(page: Page, deskId: string) {
  const response = page.waitForResponse(
    (res) =>
      res.request().method() === 'PATCH' &&
      res.url().endsWith('/api/service-desks/' + deskId),
  );
  await page.getByRole('button', { name: 'Salvar cliente e SLA' }).click();
  return (await response).status();
}

test('UT-MES-04 preserva o primeiro vínculo e o rascunho da segunda aba em conflito', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const f = await commercialOpening();
  const desk = f.assigned;
  const suffix = desk.id.slice(0, 8);
  const alphaId = randomUUID();
  const betaId = randomUUID();
  const alpha = 'Alpha ' + suffix;
  const beta = 'Beta ' + suffix;
  try {
    await f.db.organization.createMany({
      data: [
        { id: alphaId, name: alpha, acronym: 'x' + suffix },
        { id: betaId, name: beta, acronym: 'y' + suffix },
      ],
    });
    await page.goto('/login');
    await page.fill('[name="email"]', f.admin.email);
    await page.fill('[name="password"]', f.password);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');

    const second = await context.newPage();
    await draftLink(page, desk.name, f.customer.name, alpha);
    await draftLink(second, desk.name, f.customer.name, beta);
    expect(await saveClients(page, desk.id)).toBe(200);
    expect.soft(await saveClients(second, desk.id)).toBe(409);
    expect
      .soft(
        await f.db.organizationDeskEvent.findMany({
          where: { serviceDeskId: desk.id },
          select: { organizationId: true, linked: true },
        }),
      )
      .toEqual([{ organizationId: alphaId, linked: true }]);
    await expect(
      second.getByText(
        'Vínculos alterados simultaneamente; recarregue a mesa',
        { exact: true },
      ),
    ).toBeVisible();
    await expect(linkedClients(second)).toContainText(beta);
    await expect(
      second.getByRole('button', { name: 'Salvar cliente e SLA' }),
    ).toBeVisible();

    await openClients(page, desk.name);
    const persisted = linkedClients(page);
    await expect(persisted.getByRole('listitem')).toHaveCount(2);
    await expect(persisted).toContainText(f.customer.name);
    await expect(persisted).toContainText(alpha);
    await expect(persisted).not.toContainText(beta);
  } finally {
    await f.db.organizationDeskEvent.deleteMany({
      where: { serviceDeskId: desk.id },
    });
    await f.db.organization.deleteMany({
      where: { id: { in: [alphaId, betaId] } },
    });
    await f.dispose();
  }
});
