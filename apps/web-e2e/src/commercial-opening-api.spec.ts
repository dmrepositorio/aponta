import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { commercialOpening } from './support/commercial-opening';

const enabled =
  process.env['FEATURE_TICKET_COMMERCIAL_ORGANIZATION_ON_CREATE'] === 'true';
test('abertura comercial valida identidade, mesa efetiva e isolamento em PostgreSQL', async ({
  request,
}) => {
  test.skip(
    process.env['E2E_TESTING'] !== 'true',
    'Banco E2E local obrigatório',
  );
  const f = await commercialOpening();
  try {
    const { db, admin, agent, customer, assigned, other, global, item } = f;
    const payload = {
      title: 'Abertura ' + customer.id,
      description: 'Descrição de teste',
      serviceDeskId: assigned.id,
    };
    const post = (
      headers: typeof admin.headers,
      fields: Record<string, unknown>,
    ) =>
      request.post('/api/tickets', {
        headers,
        data: { ...payload, ...fields },
      });
    const explicit = { commercialOrganizationId: customer.id };
    const count = () => db.ticket.count({ where: { title: payload.title } });
    const token = await request.post('/api/api-tokens', {
      headers: agent.headers,
      data: { name: 'Abertura E2E' },
    });
    expect(token.status()).toBe(201);
    const personal = { Authorization: 'Bearer ' + (await token.json()).token };
    for (const actor of [f.limited, ...f.clients]) {
      expect((await post(actor.headers, explicit)).status()).toBe(403);
    }
    expect(await count()).toBe(0);
    if (!enabled) {
      for (const headers of [admin.headers, personal])
        expect((await post(headers, explicit)).status()).toBe(403);
      expect(await count()).toBe(0);
    } else {
      const cases = [
        { actor: admin, headers: admin.headers, fields: explicit },
        ...[agent.headers, personal].map((headers) => ({
          actor: agent,
          headers,
          fields: {
            ...explicit,
            serviceDeskId: other.id,
            catalogItemId: item.id,
          },
        })),
      ];
      for (const { actor, headers, fields } of cases) {
        const response = await post(headers, fields);
        expect(response.status()).toBe(201);
        const { id } = await response.json();
        const expected = {
          ...explicit,
          requesterId: actor.id,
          serviceDeskId: assigned.id,
        };
        expect(await db.ticket.findUnique({ where: { id } })).toMatchObject(
          expected,
        );
        const read = await request.get('/api/tickets/' + id, { headers });
        expect(read.status()).toBe(200);
        expect(await read.json()).toMatchObject(expected);
        for (const client of f.clients) {
          expect(
            (
              await request.get('/api/tickets/' + id, {
                headers: client.headers,
              })
            ).status(),
          ).toBe(404);
          const list = await request.get('/api/tickets', {
            headers: client.headers,
            params: { search: payload.title },
          });
          expect(list.status()).toBe(200);
          expect((await list.json()).meta.total).toBe(0);
        }
      }
      for (const fields of [
        { organizationId: customer.id },
        { requesterId: agent.id },
        ...[null, '', 'abc', randomUUID()].map((commercialOrganizationId) => ({
          commercialOrganizationId,
        })),
        { ...explicit, serviceDeskId: global.id },
        { ...explicit, serviceDeskId: other.id },
        {
          commercialOrganizationId: f.origin.id,
          serviceDeskId: other.id,
          catalogItemId: item.id,
        },
      ])
        expect((await post(admin.headers, fields)).status()).toBe(400);
      await db.serviceDesk.update({
        where: { id: assigned.id },
        data: { agents: { disconnect: { id: agent.id } } },
      });
      expect((await post(personal, explicit)).status()).toBe(403);
      expect(await count()).toBe(cases.length);
      if (process.env['E2E_RBAC_PERMISSION_ONLY'] === '1') {
        await db.permissionGroupUser.deleteMany({
          where: { userId: admin.id },
        });
        const minimal = await db.permissionGroup.create({
          data: {
            name: 'Mesas ' + customer.id,
            permissions: ['VIEW_ALL_SERVICE_DESKS'],
          },
        });
        try {
          await db.permissionGroupUser.create({
            data: { userId: admin.id, permissionGroupId: minimal.id },
          });
          expect((await post(admin.headers, explicit)).status()).toBe(403);
          expect(await count()).toBe(cases.length);
        } finally {
          await db.permissionGroup.delete({ where: { id: minimal.id } });
        }
      }
    }
    const original = await post(agent.headers, { serviceDeskId: other.id });
    expect(original.status()).toBe(201);
    expect(await original.json()).toMatchObject({
      requesterId: agent.id,
      commercialOrganizationId: f.origin.id,
    });
  } finally {
    await f.dispose();
  }
});

if (enabled) {
  for (const change of [
    'inativação',
    'desvinculação',
    'troca de mesa no catálogo',
  ]) {
    test(
      'não grava durante ' + change + ' concorrente do cliente',
      async ({ request }) => {
        const f = await commercialOpening();
        try {
          const { db, customer, admin, assigned } = f;
          let pending: Promise<number> | undefined;
          await db.$transaction(
            async (tx) => {
              if (change === 'inativação')
                await tx.organization.update({
                  where: { id: customer.id },
                  data: { active: false },
                });
              else if (change === 'troca de mesa no catálogo')
                await tx.serviceCatalogItem.update({
                  where: { id: f.item.id },
                  data: { defaultServiceDeskId: f.other.id },
                });
              else
                await tx.serviceDesk.update({
                  where: { id: assigned.id },
                  data: { organizations: { disconnect: { id: customer.id } } },
                });
              pending = request
                .post('/api/tickets', {
                  headers: admin.headers,
                  data: {
                    commercialOrganizationId: customer.id,
                    serviceDeskId: assigned.id,
                    catalogItemId: f.item.id,
                    title: 'Concorrência',
                    description: 'Abertura',
                  },
                })
                .then((response) => response.status());
              // Só confirmar a mudança quando a criação realmente aguardar a transação.
              await expect
                .poll(
                  async () => {
                    const [row] = await tx.$queryRaw<{ blocked: boolean }[]>`
              SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid))) AS blocked`;
                    return row.blocked;
                  },
                  { timeout: 4000 },
                )
                .toBe(true);
            },
            { timeout: 8000 },
          );
          expect(await pending).toBe(400);
          expect(
            await db.ticket.count({ where: { serviceDeskId: assigned.id } }),
          ).toBe(0);
        } finally {
          await f.dispose();
        }
      },
    );
  }
}
