import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { loginAsSeededUser } from './support/seeded-login';

for (const action of ['clique', 'Enter']) {
  test(`regulariza a empresa com ${action} sem enviar o apontamento ou perder o rascunho`, async ({
    page,
  }) => {
    const connectionString = process.env['DATABASE_URL'];
    test.skip(
      process.env['E2E_TESTING'] !== 'true' || !connectionString,
      'Banco E2E local obrigatório',
    );
    expect(['localhost', '127.0.0.1']).toContain(
      new URL(connectionString!).hostname,
    );
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
    const ticketId = randomUUID();
    const deskId = randomUUID();
    const organizationId = randomUUID();
    try {
      await prisma.ticket.upsert({
        where: { id: ticketId },
        update: {},
        create: {
          id: ticketId,
          protocol: 'TEST-' + ticketId,
          title: 'Regularização comercial',
          description: 'Chamado sem empresa',
          requester: { connect: { email: 'admin@aponta.com' } },
          serviceDesk: {
            create: {
              id: deskId,
              name: 'Mesa ' + deskId,
              ticketSections: {
                create: [{ key: 'GENERAL_INFO' }, { key: 'WORKLOGS' }],
              },
              organizations: {
                create: {
                  id: organizationId,
                  name: 'Empresa ' + organizationId,
                },
              },
            },
          },
        },
      });
      await loginAsSeededUser(page, 'admin');
      await page.goto('/tickets/' + ticketId);
      await page
        .getByRole('tab', { name: 'Apontamentos', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Apontamento', exact: true })
        .click();
      const draft = page
        .getByTestId('worklog-description-input')
        .locator('[contenteditable="true"]');
      const description = 'Rascunho a preservar';
      await draft.fill(description);
      const company = page.locator('#ticket-commercial-organization');
      await company.fill(organizationId);
      await page
        .getByRole('option', { name: 'Empresa ' + organizationId })
        .click();
      const save = page.getByRole('button', {
        name: 'Regularizar empresa comercial',
      });
      await expect(save).toBeEnabled();

      // A URL pode permanecer igual quando o navegador reenvia o formulário por GET.
      const ticketPath = '/api/tickets/' + ticketId;
      const operations: string[] = [];
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname;
        if (request.isNavigationRequest()) operations.push('navegação');
        if (path.startsWith(ticketPath) && request.method() !== 'GET')
          operations.push(request.method() + ' ' + path);
      });
      if (action === 'Enter') await save.press('Enter');
      else await save.click();
      await expect
        .poll(() => operations)
        .toEqual(['PATCH ' + ticketPath + '/worklog-context']);
      await expect(company).toHaveCount(0);
      await expect(draft).toBeVisible();
      await expect(draft).toHaveText(description);
      expect(operations).toEqual(['PATCH ' + ticketPath + '/worklog-context']);

      const refreshed = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === ticketPath &&
          response.request().method() === 'GET',
      );
      await page.reload();
      expect(await (await refreshed).json()).toMatchObject({
        commercialOrganizationId: organizationId,
      });
      expect(await prisma.worklog.count({ where: { ticketId } })).toBe(0);
    } finally {
      await prisma.ticket.deleteMany({ where: { id: ticketId } });
      await prisma.serviceDesk.deleteMany({ where: { id: deskId } });
      await prisma.organization.deleteMany({ where: { id: organizationId } });
      await prisma.$disconnect();
    }
  });
}
