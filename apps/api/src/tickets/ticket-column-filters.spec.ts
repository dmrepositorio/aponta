import { BadRequestException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { SCOPE_KEYS } from '../core/security/scope-resolver';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { findTicketColumnValues, findTickets } from './ticket-list-query';

function setup(rows: unknown[] = []) {
  const findMany = jest.fn().mockResolvedValue(rows);
  const count = jest.fn().mockResolvedValue(rows.length);
  const { ctx } = fakeTicketOperationContext({ ticket: { findMany, count } });
  const list = (columnFilters: string) =>
    findTickets(
      ctx,
      { search: 'abc', page: '2', columnFilters },
      ticketOperationAdmin,
    );
  const values = (column: string, columnFilters?: string) =>
    findTicketColumnValues(
      ctx,
      { column, columnFilters },
      ticketOperationAdmin,
    );
  return { ctx, findMany, count, list, values };
}

it('combina valores exatos e busca antes de contar e paginar', async () => {
  const { findMany, count, list } = setup();
  await list(
    JSON.stringify({
      title: ['A', 'B'],
      number: ['AP-1'],
      priority: ['HIGH'],
      origin: ['WEB'],
      status: ['OPEN'],
    }),
  );
  const { where, skip } = findMany.mock.calls[0][0];
  expect(skip).toBe(20);
  expect(where.OR).toBeDefined();
  expect(where.AND).toEqual([
    { title: { in: ['A', 'B'] } },
    { protocol: { in: ['AP-1'] } },
    { priority: { in: ['HIGH'] } },
    { source: { in: ['WEB'] } },
    { status: { in: ['OPEN'] } },
  ]);
  expect(count).toHaveBeenCalledWith({ where });
});

it('mantém o escopo da organização e remove apenas o próprio filtro para as opções', async () => {
  const { ctx, findMany } = setup([
    { requester: { organization: { name: 'A' } } },
    { requester: { organization: null } },
    { requester: { organization: { name: 'A' } } },
  ]);
  const result = await findTicketColumnValues(
    ctx,
    {
      column: 'client',
      page: '2',
      limit: '1',
      search: 'abc',
      status: 'OPEN',
      columnFilters: JSON.stringify({
        client: ['B'],
        requester: ['Ana'],
        requesterEmail: ['a@example.com'],
      }),
    },
    {
      ...ticketOperationAdmin,
      role: Role.CLIENT_MASTER,
      organizationId: 'org1',
    },
  );
  expect(result).toHaveLength(2);
  expect(result).toEqual(
    expect.arrayContaining([
      { value: 'A', count: 2 },
      { value: '', count: 1 },
    ]),
  );
  const query = findMany.mock.calls[0][0];
  expect(query.where).toMatchObject({
    requester: { organizationId: 'org1' },
    OR: expect.any(Array),
    status: 'OPEN',
    AND: [
      { requester: { name: { in: ['Ana'] } } },
      { requester: { email: { in: ['a@example.com'] } } },
    ],
  });
  expect(query.take).toBeUndefined();
  expect(query.skip).toBeUndefined();
  expect(query.select).toEqual({
    requester: { select: { organization: { select: { name: true } } } },
  });
});

it('mantém a restrição por mesa e considera o nome cadastrado só se não houver nome de exibição', async () => {
  const { ctx, findMany } = setup([
    { serviceDesk: { name: 'TI', displayName: 'Suporte' } },
    { serviceDesk: { name: 'Suporte', displayName: null } },
  ]);
  const result = await findTicketColumnValues(
    ctx,
    {
      column: 'serviceDesk',
    },
    { ...ticketOperationAdmin, role: Role.AGENT },
  );
  expect(result).toEqual([{ value: 'Suporte', count: 2 }]);
  expect(findMany.mock.calls[0][0].where.serviceDesk.OR).toBeDefined();
});

it('combina colunas opcionais com o valor vazio sem substituir condições de acesso', async () => {
  const { list, findMany } = setup();
  await list(
    JSON.stringify({
      client: [''],
      agent: [''],
      stage: [''],
      resourceGroup: [''],
      serviceDesk: ['TI'],
    }),
  );
  const { AND } = findMany.mock.calls[0][0].where;
  expect(AND).toHaveLength(5);
  expect(AND[0].OR).toContainEqual({ requester: { organization: null } });
  expect(AND[1].OR).toContainEqual({ agent: null });
  expect(AND[2].OR).toContainEqual({ stage: null });
  expect(AND[3].OR).toContainEqual({ resourceGroup: null });
  expect(AND[4]).toEqual({
    serviceDesk: {
      OR: [
        { displayName: { in: ['TI'] } },
        { displayName: null, name: { in: ['TI'] } },
      ],
    },
  });
});

it('conta apenas candidatos vencidos com a mesma regra da listagem', async () => {
  const ticket = {
    status: 'OPEN',
    createdAt: new Date(0),
    slaPausedAt: null,
    slaAccumulatedPauseTime: 0,
    responseDeadline: null,
  };
  const { ctx } = setup([
    { ...ticket, resolveDeadline: new Date(1000) },
    { ...ticket, resolveDeadline: null },
  ]);
  const result = await findTicketColumnValues(
    ctx,
    { column: 'status', overdue: 'true' },
    ticketOperationAdmin,
  );
  expect(result).toEqual([{ value: 'OPEN', count: 1 }]);
});

it.each([
  'requesterPhone',
  'requesterExtension',
  'sla',
  '__proto__',
  'constructor',
  '',
])('bloqueia a coluna %s', async (column) => {
  const { values, findMany } = setup();
  await expect(values(column)).rejects.toThrow(BadRequestException);
  expect(findMany).not.toHaveBeenCalled();
});

it.each([
  'null',
  '{"title":[]}',
  'true',
  '[]',
  '{',
  '{"title":"a"}',
  '{"title":[1]}',
  '{"origin":["desconhecida"]}',
  '{"priority":["MAX"]}',
  '{"status":["INVALID"]}',
  '{"requesterPhone":[""]}',
  '{"__proto__":[]}',
  JSON.stringify({ title: Array(101).fill('a') }),
  JSON.stringify({ title: ['a'.repeat(4000)] }),
])(
  'rejeita filtros inválidos nas duas rotas, mesmo ao omitir a própria coluna %#',
  async (filters) => {
    const { list, values, findMany } = setup();
    await expect(list(filters)).rejects.toThrow(BadRequestException);
    await expect(values('title', filters)).rejects.toThrow(BadRequestException);
    expect(findMany).not.toHaveBeenCalled();
  },
);

it('aplica o escopo RBAC de leitura própria em ambas as consultas apesar do perfil ADMIN', async () => {
  const { ctx, list, values, findMany } = setup();
  ctx.scope = new ScopeAccess(
    { isRbacPermissionOnly: () => true } as ConstructorParameters<
      typeof ScopeAccess
    >[0],
    {
      getEffectivePermissions: async (_userId: string) =>
        new Set<string>([SCOPE_KEYS.TICKETS_OWN]),
    } as ConstructorParameters<typeof ScopeAccess>[1],
  );
  const filters = JSON.stringify({ title: ['A'] });
  await list(filters);
  await values('agent', filters);
  expect(findMany).toHaveBeenCalledTimes(2);
  for (const [query] of findMany.mock.calls) {
    expect(query.where).toMatchObject({
      requesterId: ticketOperationAdmin.id,
      AND: [{ title: { in: ['A'] } }],
    });
  }
});

it.each([
  ['number', { protocol: 'AP-1' }, 'AP-1'],
  ['title', { title: 'Exemplo' }, 'Exemplo'],
  ['origin', { source: 'WEB' }, 'WEB'],
  ['priority', { priority: 'HIGH' }, 'HIGH'],
  ['stage', { stage: { name: 'Triagem' } }, 'Triagem'],
  ['resourceGroup', { resourceGroup: null }, ''],
  ['agent', { agent: null }, ''],
  ['requester', { requester: { name: 'Ana' } }, 'Ana'],
  [
    'requesterEmail',
    { requester: { email: 'a@example.com' } },
    'a@example.com',
  ],
] as const)('expõe o valor exato de %s', async (column, row, value) => {
  const { values } = setup([row]);
  expect(await values(column)).toEqual([{ value, count: 1 }]);
});
