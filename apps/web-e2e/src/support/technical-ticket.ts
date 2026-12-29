import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import {
  commercialOpening,
  addContract,
  fixtureRecord,
} from './commercial-opening';

export async function technicalTicket() {
  const f = await commercialOpening();
  const deskManager = await f.actor('AGENT_MASTER');
  await f.db.serviceDesk.update({
    where: { id: f.assigned.id },
    data: { agents: { connect: { id: deskManager.id } } },
  });
  const contract = await addContract(f);
  await f.db.technicianCostRate.createMany({
    data: [f.agent, f.limited].map((author) => ({
      userId: author.id,
      effectiveFrom: new Date(Date.now() - 8 * 86400000),
      hourlyCostCents: 3000,
    })),
  });
  const ticket = await f.db.ticket.create(
    fixtureRecord({
      protocol: 'TEST-' + randomUUID().slice(0, 8),
      title: 'Revisar acesso à rede',
      description: 'Atendimento técnico agendado',
      serviceDeskId: f.assigned.id,
      requesterId: f.clients[0].id,
      commercialOrganizationId: f.customer.id,
      agentId: f.agent.id,
    }),
  );
  const appointment = await f.db.appointment.create(
    fixtureRecord({
      userId: f.agent.id,
      ticketId: ticket.id,
      title: ticket.title,
      startTime: new Date(Date.now() - 3600000),
      endTime: new Date(Date.now() + 3600000),
    }),
  );
  async function open(page: Page, actor = f.agent) {
    await page.goto('/login');
    await page.fill('[name="email"]', actor.email);
    await page.fill('[name="password"]', f.password);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');
    await page.goto('/tickets/' + ticket.id + '?tab=apontamentos');
    await expect(page.getByTestId('tab-panel-apontamentos')).toBeVisible();
  }
  const groups: string[] = [];
  async function grant(permission: string, ...users: { id: string }[]) {
    const group = await f.db.permissionGroup.create(
      fixtureRecord({
        name: permission + ' ' + ticket.protocol,
        permissions: [permission],
        userMembers: { create: users.map((user) => ({ userId: user.id })) },
      }),
    );
    groups.push(group.id);
  }
  async function dispose() {
    const where = { ticketId: ticket.id };
    await f.db.ticketAudit.deleteMany({ where });
    await f.db.worklog.deleteMany({ where });
    await f.db.preAppointment.deleteMany({ where });
    await f.db.appointment.deleteMany({ where });
    await f.db.technicianCostRate.deleteMany({
      where: { userId: { in: [f.agent.id, f.limited.id] } },
    });
    await f.db.permissionGroup.deleteMany({ where: { id: { in: groups } } });
    await f.dispose();
  }
  return {
    ...f,
    deskManager,
    ticket,
    appointment,
    contract,
    open,
    grant,
    dispose,
  };
}
