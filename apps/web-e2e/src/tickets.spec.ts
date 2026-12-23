import { test, expect, type Page } from '@playwright/test';

/**
 * Logs in through the real login form as a seeded user
 * (apps/api/prisma/seed.ts) and waits for the dashboard to load. AGENT can
 * see and create tickets against any service desk (no CLIENT ownership
 * restriction), which is what these specs need.
 */
async function loginAsSeededUser(
  page: Page,
  account: 'agent' | 'admin' = 'agent',
) {
  await page.goto('/login');
  await page.fill('[name="email"]', account + '@aponta.com');
  await page.fill('[name="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/');
}

test.describe('ticket creation and detail view', () => {
  test('creating a ticket via the real form shows it on its detail page', async ({
    page,
  }) => {
    await loginAsSeededUser(page);

    const uniqueTitle = `E2E ticket ${Date.now()}`;
    const description = 'Created by the tickets.spec.ts E2E test.';

    // "Novo chamado" is a highlighted action BUTTON in the DS sidebar, not a
    // plain NavLink (Issue #48's acceptance criteria).
    await page.getByRole('button', { name: 'Novo chamado' }).click();
    await expect(page).toHaveURL('/tickets/new');
    await expect(page.locator('#ticket-service-desk')).toBeVisible();

    await page.fill('#ticket-title', uniqueTitle);
    // EzRichText is a Tiptap contenteditable surface, not a <textarea>.
    await page
      .locator('[data-testid="ticket-description"] [contenteditable="true"]')
      .fill(description);
    // Seeded by apps/api/prisma/seed.ts; real GET /api/service-desks populates
    // this <select>, so the option only exists once that request resolves.
    await page
      .locator('#ticket-service-desk')
      .selectOption({ label: 'General Support' });
    await page.locator('#ticket-priority').selectOption({ label: 'Alta' });
    await page.getByRole('button', { name: 'Abrir chamado' }).click();

    // POST /api/tickets succeeds -> navigate(`/tickets/${ticket.id}`).
    await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]{36}$/, {
      timeout: 10000,
    });

    await expect(
      page.getByRole('heading', { name: uniqueTitle }),
    ).toBeVisible();
    await expect(page.getByText(description)).toBeVisible();
    // DMTE-558: the editor stores HTML (<p>…</p>); the detail must render it
    // instead of printing the tags (getByText(description) alone matches the
    // escaped text too, so it cannot catch the defect).
    await expect(page.getByText('<p>')).toHaveCount(0);
    await expect(page.getByText('Alta')).toBeVisible();
    // Server-assigned fields prove this came from the real API, not a mock:
    // protocol format AP-<year>-<seq> (see tickets.service.ts) and OPEN status.
    await expect(page.getByText(/^AP-\d{4}-\d{4}$/)).toBeVisible();
    // Status renders as a <select> for agents (TicketDetail.tsx), so the
    // "Aberto" <option> text is not an independently visible DOM node even
    // when selected — assert the select's value instead of its text.
    await expect(page.locator('#ticket-status')).toHaveValue('OPEN');
  });

  test('a freshly created ticket is retrievable by reloading its detail URL', async ({
    page,
  }) => {
    await loginAsSeededUser(page);

    const uniqueTitle = `E2E reload ticket ${Date.now()}`;

    await page.goto('/tickets/new');
    await page.fill('#ticket-title', uniqueTitle);
    await page
      .locator('[data-testid="ticket-description"] [contenteditable="true"]')
      .fill('Verifies GET /api/tickets/:id.');
    await page
      .locator('#ticket-service-desk')
      .selectOption({ label: 'General Support' });
    await page.getByRole('button', { name: 'Abrir chamado' }).click();
    await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]{36}$/, {
      timeout: 10000,
    });

    const detailUrl = page.url();

    // Full reload: re-fetches the ticket from the real API via GET
    // /api/tickets/:id rather than relying on client-side cache/navigation
    // state left over from the create mutation.
    await page.reload();
    await expect(
      page.getByRole('heading', { name: uniqueTitle }),
    ).toBeVisible();
    expect(page.url()).toBe(detailUrl);

    const params = new URLSearchParams({
      view: 'list',
      search: uniqueTitle,
      limit: '10',
      sortBy: 'title',
      sortDir: 'asc',
    });
    await page.goto('/tickets?' + params);
    const row = page.getByRole('row').filter({ hasText: uniqueTitle });
    await expect(row).toBeVisible();
    await page.getByRole('button', { name: 'Busca avançada' }).click();
    await expect(page.getByLabel('Busca livre')).toHaveValue(uniqueTitle);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(row).toBeVisible();
    const resultUrl = page.url();
    expect(Object.fromEntries(new URL(resultUrl).searchParams)).toEqual(
      Object.fromEntries(params),
    );
    await row.press('Enter');
    await expect(page).toHaveURL(detailUrl);
    await page.getByRole('link', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(resultUrl);
    await expect(row).toBeVisible();
  });

  test('GH-370 AC-12: GET /api/tickets/:id and GET /api/tickets do not expose descriptionText', async ({
    page,
  }) => {
    await loginAsSeededUser(page);

    const uniqueTitle = `E2E descriptionText ${Date.now()}`;
    await page.goto('/tickets/new');
    await page.fill('#ticket-title', uniqueTitle);
    await page
      .locator('[data-testid="ticket-description"] [contenteditable="true"]')
      .fill('Texto buscavel derivado.');
    await page
      .locator('#ticket-service-desk')
      .selectOption({ label: 'General Support' });
    await page.getByRole('button', { name: 'Abrir chamado' }).click();
    await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]{36}$/, {
      timeout: 10000,
    });
    const ticketId = page.url().split('/').pop() as string;

    // Finish the first GET before listening for the reload. Chromium discards
    // response bodies from the previous document on navigation.
    await expect(
      page.getByRole('heading', { name: uniqueTitle }),
    ).toBeVisible();
    const detailResponse = page.waitForResponse(
      (r) =>
        r.request().method() === 'GET' &&
        new URL(r.url()).pathname === `/api/tickets/${ticketId}`,
    );
    await page.reload();
    const detail = await (await detailResponse).json();
    expect(detail.description).toContain('Texto buscavel derivado.');
    expect(detail).not.toHaveProperty('descriptionText');

    const listResponse = page.waitForResponse(
      (r) =>
        r.request().method() === 'GET' &&
        new URL(r.url()).pathname === '/api/tickets',
    );
    await page.goto('/tickets');
    const list = await (await listResponse).json();
    const rows: unknown[] = Array.isArray(list)
      ? list
      : (list.data ?? list.items ?? []);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row).not.toHaveProperty('descriptionText');
  });

  test('an agent can assign a ticket', async ({ page }) => {
    await loginAsSeededUser(page);

    const uniqueTitle = `Chamado para atribuição ${Date.now()}`;
    await page.goto('/tickets/new');
    await page.fill('#ticket-title', uniqueTitle);
    await page
      .locator('[data-testid="ticket-description"] [contenteditable="true"]')
      .fill('Preciso de ajuda com a atribuição.');
    await page
      .locator('#ticket-service-desk')
      .selectOption({ label: 'General Support' });
    await page.getByRole('button', { name: 'Abrir chamado' }).click();
    await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]{36}$/, {
      timeout: 10000,
    });

    // 3. DET-17: seletor virou EzSearchSelect (combobox), não mais <select>.
    const assignCombo = page.getByRole('combobox', { name: /atribuído a:/i });
    await expect(assignCombo).toBeVisible();

    // 4. Assign it to the seeded agent itself via combobox search.
    await assignCombo.fill('Seed');
    await page.getByRole('option', { name: 'Seed Agent' }).click();

    // 5. Verify the selection persisted after a full reload.
    await page.reload();
    await expect(
      page.getByRole('combobox', { name: /atribuído a:/i }),
    ).toHaveValue('Seed Agent');
  });
});

test('Chamados guarda a ordem das colunas por usuário depois de recarregar', async ({
  page,
  browser,
}) => {
  await loginAsSeededUser(page);
  await page.goto('/tickets?view=list');
  const table = page.getByRole('table', { name: 'Chamados' });
  const headers = table.getByRole('columnheader');
  await expect(headers.first()).toHaveText('Número');
  const groupBy = page.getByRole('combobox', {
    name: 'Agrupar por',
    exact: true,
  });
  await groupBy.click();
  const menu = page.getByRole('listbox', { name: 'Agrupar por' });
  await expect(menu).toBeVisible();
  // Um campo compacto não deve quebrar os rótulos de agrupamento em sílabas.
  const wrapped = await menu.getByRole('option').evaluateAll((options) =>
    options
      .filter((option) => {
        const range = document.createRange();
        range.selectNodeContents(option.querySelector('span')!);
        return range.getClientRects().length > 1;
      })
      .map((option) => option.textContent),
  );
  expect(wrapped).toEqual([]);
  await groupBy.press('Escape');
  await expect(menu).toBeHidden();
  const title = table.getByRole('columnheader', {
    name: 'Título',
    exact: true,
  });
  const waitForSave = () =>
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/me/screen-preferences/tickets-list') &&
        response.request().method() === 'PUT',
    );
  const saved = waitForSave();
  await title.dragTo(headers.first(), { targetPosition: { x: 8, y: 12 } });
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(headers.first()).toHaveText('Título');
  await expect(headers.nth(1)).toHaveText('Número');

  const width = async () => (await title.boundingBox())!.width;
  const before = await width();
  const otherWidths = () =>
    headers.evaluateAll((cells) =>
      cells.slice(1).map((cell) => cell.getBoundingClientRect().width),
    );
  const initialOthers = await otherWidths();
  const handle = title.getByTestId('ez-entity-grid-resize-handle-title');
  await handle.hover();
  const edge = (await handle.boundingBox())!;
  const resized = waitForSave();
  await page.mouse.down();
  await page.mouse.move(
    edge.x + edge.width / 2 + 45,
    edge.y + edge.height / 2,
    { steps: 6 },
  );
  await page.mouse.up();
  expect((await resized).ok()).toBe(true);
  expect(page.url()).not.toContain('sortBy=');
  expect(await otherWidths()).toEqual(initialOthers);
  await page.reload();
  await expect(headers.first()).toHaveText('Título');
  expect(Math.abs((await width()) - before - 45)).toBeLessThan(1);
  const client = table.getByRole('columnheader', {
    name: 'Cliente',
    exact: true,
  });
  const sorted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith('/tickets') &&
      new URL(response.url()).searchParams.get('sortBy') === 'organizationName',
  );
  await client.getByRole('button', { name: 'Cliente', exact: true }).click();
  expect((await sorted).ok()).toBe(true);
  await expect(page).toHaveURL(/sortBy=organizationName/);
  await expect(page).toHaveURL(/sortDir=asc/);
  await page.reload();
  await expect(client).toHaveAttribute('aria-sort', 'ascending');
  await table.getByRole('button', { name: 'Filtrar Status' }).click();
  const dialog = page.getByRole('dialog', { name: 'Filtrar Status' });
  await dialog.getByRole('checkbox', { name: /Aberto/ }).check();
  const filtered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.endsWith('/tickets') && url.searchParams.has('columnFilters')
    );
  });
  await dialog.getByRole('button', { name: 'Aplicar' }).click();
  const result = await (await filtered).json();
  expect(result.data.length).toBeGreaterThan(0);
  expect(
    result.data.every((row: { status: string }) => row.status === 'OPEN'),
  ).toBe(true);
  await page.reload();
  await expect(
    table.getByRole('button', { name: 'Filtrar Status' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Remover filtro Status/ }).click();
  await expect(page).not.toHaveURL(/columnFilters/);
  const other = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    await loginAsSeededUser(other, 'admin');
    await other.goto('/tickets?view=list');
    await expect(
      other
        .getByRole('table', { name: 'Chamados' })
        .getByRole('columnheader')
        .first(),
    ).toHaveText('Número');
  } finally {
    await other.close();
  }
  const reset = waitForSave();
  await page.getByRole('button', { name: 'Restaurar colunas' }).click();
  expect((await reset).ok()).toBe(true);
  await page.reload();
  await expect(headers.first()).toHaveText('Número');
  await expect(client).toHaveAttribute('aria-sort', 'ascending');
  expect(await title.evaluate((el) => el.style.width)).toBe('');
});

test('mantém os filtros alinhados aos títulos da grade com 13 colunas', async ({
  page,
}) => {
  await loginAsSeededUser(page);
  await page.goto('/tickets?view=list');
  const table = page.getByRole('table', { name: 'Chamados' });
  await expect(table).toBeVisible();
  const columns = page.getByRole('button', { name: 'Exibir colunas' });
  await columns.click();
  for (const name of [
    'Mesa de serviço',
    'Solicitante',
    'Criado em',
    'Atualizado em',
    'Prazo de resposta',
  ]) {
    await page.getByRole('checkbox', { name, exact: true }).check();
  }
  await columns.click();
  const headers = table.getByRole('columnheader');
  await expect(headers).toHaveCount(13);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const width of [1594, 1440, 768]) {
    await page.setViewportSize({ width, height: 800 });
    const result = await headers.evaluateAll((cells) =>
      cells.map((cell) => {
        const [sort, filter] = Array.from(
          cell.querySelectorAll('button'),
          (button) => button.getBoundingClientRect(),
        );
        return {
          height: cell.getBoundingClientRect().height,
          offset: filter
            ? Math.abs(filter.y + filter.height / 2 - sort.y - sort.height / 2)
            : 0,
        };
      }),
    );
    expect(Math.max(...result.map((cell) => cell.offset))).toBeLessThanOrEqual(
      1,
    );
    expect(Math.max(...result.map((cell) => cell.height))).toBeLessThanOrEqual(
      52,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  const frozen = await table.evaluate((grid) => {
    const scroller = grid.parentElement!;
    const cells = Array.from(
      grid.querySelectorAll('th, tbody tr:first-child td'),
    );
    const before = cells.map((cell) => cell.getBoundingClientRect().x);
    scroller.scrollLeft = 180;
    const shifts = cells.map((cell, index) =>
      Math.round(before[index] - cell.getBoundingClientRect().x),
    );
    scroller.scrollLeft = 0;
    return shifts;
  });
  expect(frozen.slice(0, 3)).toEqual([0, 0, 180]);
  expect(frozen.slice(13, 16)).toEqual([0, 0, 180]);
  // O navegador pode considerar o botão visível mesmo atrás de uma célula fixa.
  const sortStatus = table.getByRole('button', { name: 'Status', exact: true });
  const filterStatus = table.getByRole('button', {
    name: 'Filtrar Status',
    exact: true,
  });
  await filterStatus.focus();
  await table.evaluate((grid) => {
    const scroller = grid.parentElement!;
    const cells = grid.querySelectorAll('th');
    const status = grid.querySelector('th[aria-label="Status"] button')!;
    scroller.scrollLeft +=
      status.getBoundingClientRect().right -
      cells[1].getBoundingClientRect().right -
      3;
  });
  await page.keyboard.press('Shift+Tab');
  await expect(sortStatus).toBeFocused();
  const edge = await headers
    .nth(1)
    .evaluate((cell) => cell.getBoundingClientRect().right);
  expect(
    await sortStatus.evaluate((btn) => btn.getBoundingClientRect().left),
  ).toBeGreaterThanOrEqual(edge);
  await page.getByRole('button', { name: 'Restaurar colunas' }).click();
  await expect(headers).toHaveCount(8);
});

test('Chamados preserva a ordem por teclado e limpa somente a ordenação oculta', async ({
  page,
}) => {
  await loginAsSeededUser(page);
  await page.goto('/tickets?view=list&limit=10&sortBy=priority&sortDir=desc');
  const open = page.getByRole('button', { name: 'Exibir colunas' });
  const first = page
    .getByRole('table', { name: 'Chamados' })
    .getByRole('columnheader')
    .first();
  const saved = () =>
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/me/screen-preferences/tickets-list') &&
        response.request().method() === 'PUT',
    );
  await expect(first).toHaveText('Número');
  await open.click();
  const title = page.getByRole('checkbox', { name: 'Título', exact: true });
  await page
    .getByRole('checkbox', { name: 'Prioridade', exact: true })
    .uncheck();
  const update = saved();
  await title.press('Alt+ArrowUp');
  await expect(title).toBeFocused();
  await expect(first).toHaveText('Título');
  expect((await update).ok()).toBe(true);
  await page.reload();
  await expect(first).toHaveText('Título');
  await expect(
    page.getByRole('columnheader', { name: 'Prioridade' }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Prioridade · decrescente', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Limpar ordenação' }).click();
  await expect(page).not.toHaveURL(/sortBy=|sortDir=/);
  await expect(page).toHaveURL(/limit=10/);
  await open.click();
  await page
    .getByRole('group', { name: 'Colunas visíveis' })
    .getByRole('checkbox')
    .last()
    .press('Tab');
  await expect(
    page.getByRole('button', { name: 'Restaurar colunas' }),
  ).toBeFocused();
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  const reset = saved();
  await page.getByRole('button', { name: 'Restaurar colunas' }).click();
  expect((await reset).ok()).toBe(true);
});
