import { Prisma } from '@prisma/client';
import { ScopeAccess } from '../core/security/scope-access';
import { DeskAccess } from '../service-desks/desk-access';
import { isClientRole } from '../service-desks/desk-policy';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';

/** A mesma barreira vale na fila, na decisão atômica e nos dois canais de aviso. */
export async function approvalTicketScope(
  user: CurrentUserPayload,
  scope: ScopeAccess,
  desks: DeskAccess,
): Promise<Prisma.TicketWhereInput | null> {
  if (isClientRole(user)) return null;
  const [tickets, desk, actor] = await Promise.all([
    scope.ticketWhere(user),
    scope.serviceDeskWhere(user),
    desks.resolve(user),
  ]);
  // Apenas acesso a chamados próprios ou da organização não autoriza a fila interna.
  if (
    (actor.scope !== 'ALL' && actor.scope !== 'ASSIGNED') ||
    (Object.keys(tickets).length > 0 && !tickets.serviceDesk)
  )
    return null;
  const filters: Prisma.TicketWhereInput[] = [tickets, { serviceDesk: desk }];
  // Equivalente de assertListedAgentMayMutate na própria consulta da fila.
  if (actor.scope === 'ASSIGNED')
    filters.push({
      serviceDesk: {
        OR: [
          { listedGroupsOnly: false },
          { agents: { some: { id: user.id } } },
          { agentGroups: { some: { members: { some: { id: user.id } } } } },
        ],
      },
    });
  return { AND: filters };
}

/** O autor e quem lançou em seu nome não podem decidir, mesmo se têm a chave. */
export function independentApprover(id: string): Prisma.WorklogWhereInput {
  return {
    authorId: { not: id },
    OR: [{ approvalRequestedBy: null }, { approvalRequestedBy: { not: id } }],
  };
}
