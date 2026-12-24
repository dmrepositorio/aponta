import { expect, type Page } from '@playwright/test';

export async function requestPortalAcceptance(page: Page) {
  await page.getByRole('tab', { name: 'Assinatura eletrônica' }).click();
  await page.getByLabel('Resumo do atendimento').fill('Rede restabelecida.');
  await page.getByRole('button', { name: 'Solicitar pelo portal' }).click();
  await expect(page.getByText('Aguardando aceite')).toBeVisible();
}

export async function confirmAfterClosure(
  page: Page,
  ticket: string,
  jwt: string,
) {
  const portal = await page
    .context()
    .browser()!
    .newPage({
      baseURL: new URL(page.url()).origin,
      viewport: { width: 390, height: 840 },
    });
  try {
    await portal.addInitScript(
      (token) =>
        localStorage.setItem(
          'aponta-auth',
          JSON.stringify({ state: { token }, version: 0 }),
        ),
      jwt,
    );
    await portal.goto('/tickets/' + ticket);
    await expect(portal.getByText('Rede restabelecida.')).toBeVisible();
    await portal.getByRole('checkbox', { name: /Li o resumo/ }).check();
    await portal.getByRole('button', { name: 'Confirmar aceite' }).click();
    await expect(portal.getByText('Aceite confirmado')).toBeVisible();
    await portal.reload();
    await expect(portal.getByText('Aceite confirmado')).toBeVisible();
    await expect(
      portal.getByRole('button', { name: 'Confirmar aceite' }),
    ).toHaveCount(0);
  } finally {
    await portal.close();
  }
}

export async function collectInPerson(page: Page, ticket: string) {
  await page.goto('/tickets/' + ticket + '?tab=assinatura');
  await page.getByLabel('Resumo do atendimento').fill('Visita concluída.');
  await page.getByRole('button', { name: 'Assinar na tela' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome de quem assina').fill('Cliente de teste');
  const pad = dialog.getByLabel('Área de assinatura');
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + 12, { steps: 8 });
  await page.mouse.move(box.x + 120, box.y + 45, { steps: 8 });
  await page.mouse.up();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Confirmar assinatura' }).click();
  await expect(page.getByText('Assinatura registrada')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Cliente de teste')).toBeVisible();
  await expect(page.getByLabel('Assinatura registrada na tela')).toBeVisible();
}
