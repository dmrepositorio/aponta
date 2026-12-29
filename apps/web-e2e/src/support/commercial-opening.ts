import { JwtService } from '@nestjs/jwt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { hash } from 'bcryptjs';
import { linkFixtureUserToDefaultPermissionGroup } from './permission-groups';

export function fixtureRecord<T>(fields: T) {
  return { data: fields };
}

export async function commercialOpening() {
  const connectionString = process.env['DATABASE_URL'];
  const secret = process.env['JWT_SECRET'];
  if (
    process.env['E2E_TESTING'] !== 'true' ||
    !connectionString ||
    !secret ||
    !['127.0.0.1', 'localhost'].includes(new URL(connectionString).hostname)
  )
    throw new Error('Abertura comercial exige banco E2E local');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const suffix = randomUUID().slice(0, 8);
  const password = randomUUID();
  const passwordHash = await hash(password, 4);
  const customer = await db.organization.create(
    fixtureRecord({ name: 'Comercial ' + suffix, acronym: 'a' + suffix }),
  );
  const origin = await db.organization.create(
    fixtureRecord({ name: 'Origem ' + suffix, acronym: 'b' + suffix }),
  );
  const billing = await db.permissionGroup.create(
    fixtureRecord({
      name: 'Comercial ' + suffix,
      permissions: ['MANAGE_BILLING', 'MANAGE_JIRA_GITHUB_ISSUES'],
    }),
  );
  const identities: string[] = [];
  async function actor(
    role: Role,
    organizationId?: string,
    canBill = false,
    displayName?: string,
  ) {
    const email = randomUUID() + '@e2e.invalid';
    const user = await db.user.create(
      fixtureRecord({
        role,
        organizationId,
        email,
        name: displayName ?? role + ' ' + suffix,
        password: passwordHash,
      }),
    );
    identities.push(user.id);
    await linkFixtureUserToDefaultPermissionGroup(db, user.id, role);
    if (canBill)
      await db.permissionGroupUser.create(
        fixtureRecord({ userId: user.id, permissionGroupId: billing.id }),
      );
    const token = new JwtService({ secret }).sign(
      { sub: user.id, email, role, organizationId },
      { expiresIn: '10m' },
    );
    return {
      id: user.id,
      email,
      headers: { Authorization: 'Bearer ' + token },
    };
  }
  const admin = await actor('ADMIN');
  const agent = await actor('AGENT', origin.id, true, 'Ana Costa');
  const limited = await actor('AGENT', origin.id, false, 'Bruno Lima');
  const clients = [
    await actor('CLIENT', customer.id),
    await actor('CLIENT_MASTER', customer.id),
  ];
  async function desk(name: string, id?: string) {
    return db.serviceDesk.create(
      fixtureRecord({
        name: name + ' ' + suffix,
        agents: { connect: [{ id: agent.id }, { id: limited.id }] },
        organizations: id ? { connect: { id } } : undefined,
        ticketSections: {
          create: [
            { key: 'GENERAL_INFO' },
            { key: 'WORKLOGS' },
            { key: 'GITHUB' },
          ],
        },
      }),
    );
  }
  const assigned = await desk('Atendimento', customer.id);
  const other = await desk('Origem', origin.id);
  const global = await desk('Global');
  const category = await db.serviceCatalogCategory.create(
    fixtureRecord({
      name: 'Catálogo ' + suffix,
      isActive:
        process.env['FEATURE_TICKET_COMMERCIAL_ORGANIZATION_ON_CREATE'] ===
        'true',
    }),
  );
  const item = await db.serviceCatalogItem.create(
    fixtureRecord({
      title: 'Serviço ' + suffix,
      categoryId: category.id,
      defaultServiceDeskId: assigned.id,
    }),
  );
  async function dispose() {
    try {
      const desks = [assigned.id, other.id, global.id];
      await db.ticket.deleteMany({ where: { serviceDeskId: { in: desks } } });
      const contract = { organizationId: customer.id };
      await db.contractTerm.deleteMany({ where: { contract } });
      await db.contractLifecycleEvent.deleteMany({ where: { contract } });
      await db.contract.deleteMany({ where: contract });
      await db.serviceCatalogCategory.delete({ where: { id: category.id } });
      await db.serviceDesk.deleteMany({ where: { id: { in: desks } } });
      await db.apiToken.deleteMany({ where: { userId: { in: identities } } });
      await db.user.deleteMany({ where: { id: { in: identities } } });
      await db.permissionGroup.delete({ where: { id: billing.id } });
      await db.organization.deleteMany({
        where: { id: { in: [customer.id, origin.id] } },
      });
    } finally {
      await db.$disconnect();
    }
  }
  return {
    db,
    actor,
    customer,
    origin,
    admin,
    agent,
    limited,
    clients,
    assigned,
    other,
    global,
    item,
    password,
    dispose,
  };
}

export async function addContract(
  f: Awaited<ReturnType<typeof commercialOpening>>,
) {
  const startsAt = new Date(Date.now() - 7 * 86400000);
  const state = {
    approved: true,
    active: true,
    startsAt,
    effectiveFrom: startsAt,
  };
  return f.db.contract.create(
    fixtureRecord({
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
    }),
  );
}
