import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DESK_CATALOG_SELECT,
  DeskActor,
  isDeskUsableBy,
} from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';

function unavailable(): never {
  throw new BadRequestException(
    'Empresa indisponível para esta mesa. Confira o cliente e o serviço selecionados.',
  );
}

export async function lockCommercialLink(
  tx: Prisma.TransactionClient,
  user: CurrentUserPayload,
  actor: DeskActor,
  organizationId: string,
  serviceDeskId: string,
  catalogItemId?: string,
): Promise<void> {
  async function requireRow(query: Prisma.Sql) {
    if (!(await tx.$queryRaw<unknown[]>(query)).length) unavailable();
  }

  // Mesma ordem dos vínculos em OrganizationsService. Leituras simultâneas
  // podem prosseguir, mas a inativação ou desvinculação precisa aguardar.
  await requireRow(Prisma.sql`
    SELECT id FROM "Organization"
    WHERE id = ${organizationId} AND active FOR SHARE`);
  await requireRow(Prisma.sql`
    SELECT id FROM "ServiceDesk"
    WHERE id = ${serviceDeskId} AND active AND "acceptingNewTickets" FOR SHARE`);

  // A e B são respectivamente Organization e ServiceDesk na relação N:N do Prisma.
  await requireRow(Prisma.sql`
    SELECT "A" FROM "_OrganizationToServiceDesk"
    WHERE "A" = ${organizationId} AND "B" = ${serviceDeskId} FOR SHARE`);
  if (catalogItemId) {
    await requireRow(Prisma.sql`
      SELECT id FROM "ServiceCatalogItem"
      WHERE id = ${catalogItemId} AND "isActive"
        AND "defaultServiceDeskId" = ${serviceDeskId} FOR SHARE`);
  }
  const desk = await tx.serviceDesk.findUnique({
    where: { id: serviceDeskId },
    select: { ...DESK_CATALOG_SELECT, organizations: false },
  });
  if (!desk?.active || !desk.acceptingNewTickets) unavailable();
  if (
    !isDeskUsableBy(desk, user, actor) ||
    ((desk.internalUse || desk.openByAgentsOnly) && !actor.canUseInternalDesks)
  ) {
    throw new ForbiddenException(
      'Você não tem acesso para criar tickets nesta mesa.',
    );
  }
}
