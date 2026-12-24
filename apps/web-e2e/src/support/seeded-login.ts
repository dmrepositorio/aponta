import { expect, type Page } from '@playwright/test';

/**
 * Logs in through the real login form as a seeded user
 * (apps/api/prisma/seed.ts) and waits for the dashboard to load. AGENT can
 * see and create tickets against any service desk (no CLIENT ownership
 * restriction), which is what these specs need.
 */
export async function loginAsSeededUser(
  page: Page,
  account: 'agent' | 'admin' = 'agent',
) {
  await page.goto('/login');
  await page.fill('[name="email"]', account + '@aponta.com');
  await page.fill('[name="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/');
}
