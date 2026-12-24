import { test, expect } from '@playwright/test';
import { loginAsSeededUser } from './support/seeded-login';

test('o compromisso persiste na Agenda e só no chamado de origem', async ({
  page,
}) => {
  await loginAsSeededUser(page, 'agent');
  const token = await page.evaluate(
    () => JSON.parse(localStorage.getItem('aponta-auth') || '{}').state.token,
  );
  const headers = { Authorization: 'Bearer ' + token };
  const desks = await page.request.get('/api/service-desks', { headers });
  const desk = (await desks.json()).find(
    (item: { name: string }) => item.name === 'General Support',
  );
  async function createTicket(title: string) {
    const response = await page.request.post('/api/tickets', {
      headers,
      data: {
        title,
        description: 'Agendar visita',
        priority: 'MEDIUM',
        serviceDeskId: desk.id,
      },
    });
    expect(response.ok()).toBeTruthy();
    return response.json();
  }
  const first = await createTicket('Visita ' + Date.now());
  const second = await createTicket('Outro chamado ' + Date.now());
  const panel = page.getByTestId('tab-panel-compromissos');
  await page.goto('/tickets/' + first.id + '?tab=compromissos');
  await panel.getByRole('button', { name: 'Novo compromisso' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Salvar' })
    .click();
  await expect(panel.getByRole('listitem')).toHaveCount(1);
  await page.reload();
  await expect(panel.getByRole('listitem')).toHaveCount(1);
  await page.goto('/tickets/' + second.id + '?tab=compromissos');
  await expect(panel.getByText(/Nenhum compromisso/)).toBeVisible();
  await page.goto('/schedule');
  await expect(page.getByLabel(new RegExp(first.title)).first()).toBeVisible();
});
