import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { commercialOpening, addContract } from './commercial-opening';

export async function technicalTicket() {
  const f = await commercialOpening();
  const contract = await addContract(f);
  const ticket = await f.db.ticket.create({
    data: {
      protocol: 'TEST-' + randomUUID().slice(0, 8),
      title: 'Revisar acesso à rede',
      description: 'Atendimento técnico agendado',
      serviceDeskId: f.assigned.id,
      requesterId: f.clients[0].id,
      commercialOrganizationId: f.customer.id,
      agentId: f.agent.id,
    },
  });
  const appointment = await f.db.appointment.create({
    data: {
      userId: f.agent.id,
      ticketId: ticket.id,
      title: ticket.title,
      startTime: new Date(Date.now() - 3600000),
      endTime: new Date(Date.now() + 3600000),
    },
  });
  async function open(page: Page, actor = f.agent) {
    await page.goto('/login');
    await page.fill('[name="email"]', actor.email);
    await page.fill('[name="password"]', f.password);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');
    await page.goto('/tickets/' + ticket.id + '?tab=apontamentos');
    await expect(page.getByTestId('tab-panel-apontamentos')).toBeVisible();
  }
  async function dispose() {
    const where = { ticketId: ticket.id };
    await f.db.worklog.deleteMany({ where });
    await f.db.preAppointment.deleteMany({ where });
    await f.db.appointment.deleteMany({ where });
    await f.dispose();
  }
  return { ...f, ticket, appointment, contract, open, dispose };
}
