import { test, expect, type Page } from '@playwright/test';
import { commercialOpening } from './support/commercial-opening';

type Scenario = Awaited<ReturnType<typeof commercialOpening>>;
async function chooseCustomer(page: Page, selector: string, name: string) {
  const input = page.locator(selector);
  await input.fill(name);
  await expect(page.getByRole('option', { name, exact: true })).toBeVisible();
  await input.press('Enter');
  await expect(input).toHaveValue(name);
}
async function addContract(f: Scenario) {
  const startsAt = new Date(Date.now() - 7 * 86400000);
  const state = {
    approved: true,
    active: true,
    startsAt,
    effectiveFrom: startsAt,
  };
  return f.db.contract.create({
    data: {
      name: 'Contrato ' + f.customer.name,
      organizationId: f.customer.id,
      type: 'HOURLY',
      startsAt,
      approved: true,
      hourlyRateCents: 12000,
      serviceDesks: { connect: { id: f.assigned.id } },
      terms: {
        create: {
          ...state,
          type: 'HOURLY',
          hourlyRateCents: 12000,
          serviceDeskIds: [f.assigned.id],
        },
      },
      lifecycleEvents: { create: state },
    },
  });
}
async function openForm(page: Page, f: Scenario, catalog: boolean) {
  const actor = catalog ? f.agent : f.admin;
  await page.goto('/login');
  await page.fill('[name="email"]', actor.email);
  await page.fill('[name="password"]', f.password);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/');
  await page.goto('/tickets/new');
  if (catalog) {
    await chooseCustomer(page, '#catalog-organization', f.customer.name);
    await page.getByRole('button', { name: f.item.title }).click();
    await expect(page.locator('#ticket-organization')).toBeDisabled();
  } else {
    await page
      .getByRole('button', { name: /abrir chamado em branco/i })
      .click();
    await chooseCustomer(page, '#ticket-organization', f.customer.name);
    await page.selectOption('#ticket-service-desk', f.assigned.id);
    await page.fill('#ticket-title', 'Impressora sem conexão');
  }
  await page
    .locator('[data-testid="ticket-description"] [contenteditable="true"]')
    .fill('Preservar a descrição');
  await expect(
    page.getByText('Define a empresa comercial deste chamado.'),
  ).toBeVisible();
  return actor;
}
if (
  process.env['FEATURE_TICKET_COMMERCIAL_ORGANIZATION_ON_CREATE'] === 'true'
) {
  for (const width of [390, 1440]) {
    test(
      'grava empresa e mantém solicitante em ' + width + ' px',
      async ({ page }, info) => {
        test.setTimeout(60000);
        page.setDefaultTimeout(7000);
        await page.setViewportSize({ width, height: 900 });
        const f = await commercialOpening();
        try {
          const contract = await addContract(f);
          const actor = await openForm(page, f, width === 390);
          await page.evaluate(() => window.scrollTo(0, 0));
          await expect
            .poll(() =>
              page.evaluate(() => document.documentElement.scrollWidth),
            )
            .toBeLessThanOrEqual(width);
          await page.screenshot({
            path: info.outputPath('abertura-' + width + '.png'),
            fullPage: true,
          });
          const created = page.waitForResponse(
            (r) =>
              r.request().method() === 'POST' &&
              new URL(r.url()).pathname === '/api/tickets',
          );
          await page
            .getByRole('button', { name: 'Abrir chamado', exact: true })
            .click();
          const post = await created;
          expect(post.status()).toBe(201);
          const { id } = await post.json();
          const expected = {
            commercialOrganizationId: f.customer.id,
            requesterId: actor.id,
          };
          expect(post.request().postDataJSON().commercialOrganizationId).toBe(
            f.customer.id,
          );
          await expect(page).toHaveURL('/tickets/' + id);
          // A URL muda antes de o detalhe consumir o primeiro GET. Aguardar o
          // título evita capturar essa resposta e perdê-la durante a recarga.
          await expect(
            page.getByRole('heading', {
              name: width === 390 ? f.item.title : 'Impressora sem conexão',
              exact: true,
            }),
          ).toBeVisible();
          const read = page.waitForResponse(
            (r) =>
              new URL(r.url()).pathname === '/api/tickets/' + id &&
              r.request().method() === 'GET',
          );
          await page.reload();
          expect(await (await read).json()).toMatchObject(expected);
          const general = page.getByTestId('tab-panel-geral');
          await expect(
            general.getByText(
              f.customer.acronym?.toUpperCase() + ' · ' + f.customer.name,
              { exact: true },
            ),
          ).toBeVisible();
          await expect(general.getByText('Validação (Checklist)')).toHaveCount(
            0,
          );
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
          expect(await f.db.ticket.findUnique({ where: { id } })).toMatchObject(
            expected,
          );
          await page.getByRole('tab', { name: 'GitHub', exact: true }).click();
          await expect(
            page
              .getByTestId('tab-panel-github')
              .getByText(f.customer.name, { exact: true }),
          ).toBeVisible();
          await page
            .getByRole('tab', { name: 'Apontamentos', exact: true })
            .click();
          await page
            .getByRole('button', { name: 'Apontamento', exact: true })
            .click();
          await expect(
            page.locator('#worklog-contract option', {
              hasText: contract.name!,
            }),
          ).toHaveCount(1);
          await expect(
            page.locator('#ticket-commercial-organization'),
          ).toHaveCount(0);
          expect(await f.db.worklog.count({ where: { ticketId: id } })).toBe(0);
        } finally {
          await f.dispose();
        }
      },
    );
  }
  test('recupera o cliente do catálogo sem perder a descrição', async ({
    page,
  }) => {
    const f = await commercialOpening();
    try {
      await openForm(page, f, true);
      await f.db.organization.update({
        where: { id: f.customer.id },
        data: { active: false },
      });
      await page
        .getByRole('button', { name: 'Abrir chamado', exact: true })
        .click();
      await page.getByRole('button', { name: 'Trocar cliente' }).click();
      await expect(page.locator('#ticket-organization')).toBeFocused();
      await expect(page.locator('#ticket-title')).toHaveValue(f.item.title);
      await expect(page.getByTestId('ticket-description')).toContainText(
        'Preservar a descrição',
      );
      expect(
        await f.db.ticket.count({ where: { serviceDeskId: f.assigned.id } }),
      ).toBe(0);
    } finally {
      await f.dispose();
    }
  });
}
