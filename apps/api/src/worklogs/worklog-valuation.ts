import { BadRequestException } from '@nestjs/common';
import { Prisma, ValuationType } from '@prisma/client';
import { CreateWorklogDto } from './dto/create-worklog.dto';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { allocateCommercialSegments } from './commercial-valuation';
import { WorklogOperationContext } from './worklog-operation-context';
import {
  commercialContext,
  contractCovers,
} from './worklog-commercial-context';

// Valoração do apontamento pelo contrato vigente (#623: saiu do WorklogsService sem mudar o texto).

export async function computeValuation(
  ctx: WorklogOperationContext,
  database: Prisma.TransactionClient,
  dto: CreateWorklogDto,
  valuationType: ValuationType,
  billable: boolean,
  start: Date,
  end: Date,
  ticketId: string,
  user: CurrentUserPayload,
  authorId: string,
) {
  const { ticket, organizationId, contracts } = await commercialContext(
    ctx,
    database,
    ticketId,
    user,
    start,
    end,
    dto.contractId,
  );
  if (contracts.length > 1)
    throw new BadRequestException('Selecione o contrato para o apontamento');
  if (!contracts.length)
    throw new BadRequestException(
      'Nenhum contrato aprovado e vigente cobre esta empresa e mesa; regularize o cadastro',
    );
  const contract = contracts[0];
  await database.$queryRaw(
    Prisma.sql`SELECT id FROM "Contract" WHERE id = ${contract.id} FOR UPDATE`,
  );
  const current = await database.contract.findUniqueOrThrow({
    where: { id: contract.id },
    include: {
      terms: true,
      lifecycleEvents: {
        orderBy: [{ effectiveFrom: 'asc' }, { createdAt: 'asc' }],
      },
      serviceDesks: { select: { id: true } },
    },
  });
  if (
    !contractCovers(current, organizationId, ticket.serviceDeskId, start, end)
  )
    throw new BadRequestException('Contrato não está mais elegível');
  // The same User lock is held by append-only cost changes.
  await database.$queryRaw(
    Prisma.sql`SELECT id FROM "User" WHERE id = ${authorId} FOR UPDATE`,
  );
  const costRates = await database.technicianCostRate.findMany({
    where: { userId: authorId, effectiveFrom: { lt: end } },
    orderBy: { effectiveFrom: 'asc' },
  });
  const previous =
    billable && valuationType === ValuationType.CONTRACT
      ? await database.worklog.findMany({
          where: {
            contractId: contract.id,
            valuationType: ValuationType.CONTRACT,
            billable: true,
            voidedAt: null,
          },
          select: { valuationSnapshot: true },
        })
      : [];
  const priorSegments = previous.flatMap((log) => {
    const snapshot = log.valuationSnapshot as {
      segments?: Array<{ cycleStart: string; minutes: number }>;
    } | null;
    return snapshot?.segments ?? [];
  });
  const segments = allocateCommercialSegments({
    start,
    end,
    terms: current.terms,
    costRates,
    previous: priorSegments,
    valuationType,
    billable,
    manualCents:
      valuationType === ValuationType.MANUAL
        ? Math.round((dto.value ?? 0) * 100)
        : undefined,
  });
  const cents = segments.reduce((sum, part) => sum + part.amountCents, 0);
  const costCents = segments.some((part) => part.costCents === null)
    ? null
    : segments.reduce((sum, part) => sum + (part.costCents ?? 0), 0);
  if (cents > 2147483647 || (costCents !== null && costCents > 2147483647))
    throw new BadRequestException('Valor excede o limite permitido');
  const snapshot: Prisma.InputJsonObject = {
    version: 2,
    currency: 'BRL',
    timeConvention: 'UTC',
    allocation: 'REGISTRATION_ORDER',
    organizationId,
    organizationName: ticket.commercialOrganization?.name ?? '',
    serviceDeskId: ticket.serviceDeskId,
    valuationType,
    contractId: current.id,
    contractName: current.name,
    contractType: current.type,
    recordedById: user.id,
    performedById: authorId,
    ...(valuationType === ValuationType.BONUS
      ? { authorizedById: user.id, authorizedAt: new Date().toISOString() }
      : {}),
    includedMinutes: current.includedMinutes,
    segments: segments.map((part) => ({ ...part })),
  };
  return {
    value: cents / 100,
    valueCents: cents,
    costCents,
    contractId: current.id,
    valuationSnapshot: snapshot,
  };
}
