import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { TicketOperationContext } from './ticket-operation-context';

/** Recusa a escolha explícita de quem não pode fazê-la, antes de consultar a empresa (#1051). */
export async function assertMayChooseCommercialOrganization(
  ctx: TicketOperationContext,
  user: CurrentUserPayload,
): Promise<void> {
  if (await ctx.commercialAccess?.canChoose(user)) return;
  throw new ForbiddenException(
    'Você não tem permissão para definir a empresa comercial do chamado',
  );
}

/**
 * Empresa ativa e vinculada à mesa ativa que recebe chamados. Roda na transação que grava o
 * chamado, e o FOR SHARE segura as três linhas até o commit: retirar o vínculo ou inativar a
 * empresa no meio da abertura espera, ou faz esta consulta voltar vazia. A mensagem é a mesma para
 * empresa inexistente, inativa ou de outra mesa, para não revelar dados de outro cliente.
 */
export async function lockCommercialOrganizationLink(
  database: Prisma.TransactionClient,
  organizationId: string,
  serviceDeskId: string,
): Promise<void> {
  const linked = await database.$queryRaw<{ id: string }[]>(
    Prisma.sql`SELECT organization.id
      FROM "_OrganizationToServiceDesk" link
      JOIN "Organization" organization ON organization.id = link."A"
      JOIN "ServiceDesk" desk ON desk.id = link."B"
      WHERE link."A" = ${organizationId}
        AND link."B" = ${serviceDeskId}
        AND organization.active
        AND desk.active
        AND desk."acceptingNewTickets"
      FOR SHARE`,
  );
  if (linked.length === 0) {
    throw new BadRequestException(
      'Este cliente não pode ser a empresa comercial de um chamado nesta mesa',
    );
  }
}
