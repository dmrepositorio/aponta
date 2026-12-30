import { expect, test, type Page } from '@playwright/test';
import { loginAsSeededUser } from './support/seeded-login';

function pdf(name: string, megabytes: number, sample: Buffer) {
  const buffer = Buffer.alloc(megabytes * 1024 * 1024, ' ');
  // Espaços antes do fim mantêm os offsets da tabela de referências do PDF.
  const end = sample.lastIndexOf('startxref');
  sample.copy(buffer, 0, 0, end);
  sample.copy(buffer, buffer.length - (sample.length - end), end);
  return { name, mimeType: 'application/pdf', buffer };
}

async function submitWithAttachments(page: Page, title: string) {
  const sample = await page.pdf();
  await loginAsSeededUser(page, 'agent');
  await page.goto('/tickets/new');
  await page.fill('#ticket-title', title);
  await page
    .locator('[data-testid="ticket-description"] [contenteditable="true"]')
    .fill('Conferir arquivos anexados.');
  await page
    .locator('#ticket-service-desk')
    .selectOption({ label: 'General Support' });
  await page
    .getByTestId('ticket-attachments')
    .locator('input[type=file]')
    .setInputFiles([
      pdf('valido.pdf', 2, sample),
      pdf('grande.pdf', 11, sample),
      {
        name: 'teste.exe',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('Apenas texto de teste.'),
      },
    ]);
  await page.getByRole('button', { name: 'Abrir chamado' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test('UT-TIC-07 distingue tamanho e tipo sem perder o anexo válido ou duplicar o chamado', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const uploads: number[] = [];
  let created = 0;
  page.on('response', (response) => {
    if (response.request().method() !== 'POST') return;
    const path = new URL(response.url()).pathname;
    if (path === '/api/tickets') created++;
    if (/^\/api\/tickets\/[^/]+\/attachments$/.test(path))
      uploads.push(response.status());
  });

  await submitWithAttachments(page, 'Conferência de anexos ' + Date.now());
  const valid = page.getByRole('link', { name: 'valido.pdf', exact: true });
  await expect(valid).toBeVisible();
  try {
    expect(created).toBe(1);
    expect(uploads.sort()).toEqual([201, 400, 413]);
    const warning = page
      .getByRole('alert')
      .filter({ hasText: 'Chamado criado, mas com pendências' });
    await expect(warning).toBeVisible();
    await warning.screenshot({
      path: test.info().outputPath('avisos-anexos.png'),
    });
    await expect
      .soft(warning.getByRole('listitem'))
      .toHaveText([
        'O anexo "grande.pdf" excede o limite de 10 MB.',
        'Tipo de arquivo não permitido: "teste.exe".',
      ]);
    const loaded = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        response.url().endsWith('/attachments'),
    );
    await page.reload();
    const files: { originalName: string }[] = await (await loaded).json();
    expect(files.map((file) => file.originalName)).toEqual(['valido.pdf']);
    await expect(valid).toBeVisible();
  } finally {
    // O banco é descartável, mas o upload em disco deve sair pela própria tela.
    await page
      .getByRole('listitem')
      .filter({ has: valid })
      .getByRole('button', { name: 'Remover' })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Confirmar' })
      .click();
    await expect(valid).toHaveCount(0);
  }
});
