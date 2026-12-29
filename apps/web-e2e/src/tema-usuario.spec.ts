import { expect, test, type Page } from '@playwright/test';
import { commercialOpening } from './support/commercial-opening';

const appearance = '/api/me/screen-preferences/appearance';

async function enterAccount(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.fill('[name="email"]', email);
  await page.fill('[name="password"]', password);
  const loaded = page.waitForResponse(
    (response) =>
      response.url().endsWith(appearance) &&
      response.request().method() === 'GET',
  );
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/');
  expect((await loaded).ok()).toBeTruthy();
}

async function chooseTheme(page: Page, email: string, label: string) {
  await page.locator('header').getByText(email).click();
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith(appearance) &&
      response.request().method() === 'PUT',
  );
  await page.getByText(label, { exact: true }).click();
  expect((await saved).ok()).toBeTruthy();
}

async function deskContrast(page: Page) {
  const text = page
    .getByRole('combobox', { name: 'Mesa', exact: true })
    .getByText('Mesa: Todas');
  await expect(text).toBeVisible();
  return text.evaluate((label) => {
    // Ao carregar as preferências do quadro, o Kanban pode substituir o nó entre as leituras.
    if (!label.isConnected) return Number.NaN;
    // O texto e o botão são transparentes. A superfície fica no primeiro pai opaco.
    let surface = label;
    while (
      getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)' &&
      surface.parentElement
    ) {
      surface = surface.parentElement;
    }
    function luminance(rgb: string) {
      if (!rgb.startsWith('rgb('))
        throw new Error('Cor opaca sRGB esperada: ' + rgb);
      const [r, g, b] = (rgb.match(/\d+/g) ?? []).map((channel) => {
        const value = Number(channel) / 255;
        return value <= 0.04045
          ? value / 12.92
          : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const foreground = luminance(getComputedStyle(label).color);
    const background = luminance(getComputedStyle(surface).backgroundColor);
    return (
      (Math.max(foreground, background) + 0.05) /
      (Math.min(foreground, background) + 0.05)
    );
  });
}

test('#721 tema da conta entre navegadores, isolamento, sistema e contraste no Kanban', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const fixture = await commercialOpening();
  const second = await browser.newPage({ baseURL, colorScheme: 'light' });
  const { admin, agent, password } = fixture;
  try {
    await enterAccount(page, admin.email, password);
    await chooseTheme(page, admin.email, 'Tema escuro');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await enterAccount(second, admin.email, password);
    await expect(second.locator('html')).toHaveAttribute('data-theme', 'dark');
    await second.goto('/tickets?view=kanban');
    await expect(second.locator('html')).toHaveAttribute('data-theme', 'dark');
    for (const width of [1440, 390]) {
      await second.setViewportSize({ width, height: 900 });
      await expect
        .configure({ soft: true })
        .poll(() => deskContrast(second), {
          message: 'Contraste da mesa em ' + width + 'px',
        })
        .toBeGreaterThanOrEqual(4.5);
    }

    await page.locator('header').getByText(admin.email).click();
    await page.getByText('Sair', { exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
    await enterAccount(page, agent.email, password);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await chooseTheme(page, agent.email, 'Tema do sistema');
    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        colorScheme,
      );
    }
    const refresh = second.waitForResponse((response) =>
      response.url().endsWith(appearance),
    );
    await second.reload();
    expect(await (await refresh).json()).toEqual({ theme: 'dark' });
    await expect(second.locator('html')).toHaveAttribute('data-theme', 'dark');
  } finally {
    await second.close();
    await fixture.dispose();
  }
});
