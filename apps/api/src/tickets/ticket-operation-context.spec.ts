import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { DeskAccess } from '../service-desks/desk-access';
import { fakeTicketOperationContext } from '../testing/fake-ticket-operation-context';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  assertListedTicketMutation,
  deskActorFor,
  ticketWhereFor,
} from './ticket-operation-context';

const agent = { id: 'ag-1', role: Role.AGENT } as CurrentUserPayload;

describe('assertListedTicketMutation (#605)', () => {
  function setup(desk: unknown) {
    return fakeTicketOperationContext({
      serviceDesk: { findUnique: jest.fn().mockResolvedValue(desk) },
    });
  }

  it('mesa inexistente não trava (quem chama decide o 404/400)', async () => {
    const { ctx } = setup(null);
    await expect(
      assertListedTicketMutation(ctx, 'd1', agent),
    ).resolves.toBeUndefined();
  });

  it('mesa restrita barra atendente fora da lista', async () => {
    const { ctx } = setup({
      listedGroupsOnly: true,
      agents: [],
      agentGroups: [],
    });
    await expect(
      assertListedTicketMutation(ctx, 'd1', agent),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('mesa restrita aceita atendente vinculado', async () => {
    const { ctx } = setup({
      listedGroupsOnly: true,
      agents: [{ id: 'ag-1' }],
      agentGroups: [],
    });
    await expect(
      assertListedTicketMutation(ctx, 'd1', agent),
    ).resolves.toBeUndefined();
  });
});

describe('ticketWhereFor e deskActorFor (#605)', () => {
  it('sem ScopeAccess usa o escopo por perfil; com ele, o do ScopeAccess', async () => {
    const { ctx } = fakeTicketOperationContext();
    const client = { id: 'c1', role: Role.CLIENT } as CurrentUserPayload;
    expect(await ticketWhereFor(ctx, client)).toEqual({ requesterId: 'c1' });

    const scoped = { flag: true } as const;
    const ticketWhere = jest.fn().mockResolvedValue(scoped);
    ctx.scope = { ticketWhere } as unknown as ScopeAccess;
    expect(await ticketWhereFor(ctx, client)).toBe(scoped);
    expect(ticketWhere).toHaveBeenCalledWith(client);
  });

  it('sem DeskAccess não há ator; com ele, o ator resolvido', async () => {
    const { ctx } = fakeTicketOperationContext();
    expect(deskActorFor(ctx, agent)).toBeUndefined();

    const actor = { scope: 'ALL' };
    const resolve = jest.fn().mockResolvedValue(actor);
    ctx.deskAccess = { resolve } as unknown as DeskAccess;
    await expect(deskActorFor(ctx, agent)).resolves.toBe(actor);
  });
});
