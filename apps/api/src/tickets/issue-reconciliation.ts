import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  staleDelivery,
  type issueContext,
  type issueTarget,
} from './issue-delivery';
import { parseGithubLink } from './ticket-github-link-input';

const duplicateIssue = z.union([
  z.object({ code: z.literal('P2002') }),
  z.object({
    code: z.literal('P2010'),
    meta: z.union([
      z.object({ code: z.literal('23505') }),
      z.object({
        driverAdapterError: z.object({
          cause: z.object({ originalCode: z.literal('23505') }),
        }),
      }),
    ]),
  }),
]);

const confirmation = z.strictObject({
  requestId: z.uuid(),
  confirmed: z.literal(true),
  url: z.string().max(2048).nullable(),
});

export function parseConfirmation(body: unknown) {
  const parsed = confirmation.safeParse(body);
  if (!parsed.success)
    throw new BadRequestException(
      'Confirme a conferência da publicação no GitHub.',
    );
  return parsed.data;
}

export function confirmedNumber(url: string | null, repository: string) {
  if (url === null) return null;
  const link = parseGithubLink({ url }, [repository]);
  if (link.kind !== 'ISSUE')
    throw new BadRequestException('Informe a URL de uma issue.');
  return link.number;
}

// Um POST tem limite de 10 s. Após queda do processo, aguarde uma janela
// conservadora antes de permitir uma decisão manual sem marcador de falha.
const abandonedAfterMs = 120_000;
type Context = Awaited<ReturnType<typeof issueContext>>;
export async function uncertainIssues(
  db: Prisma.TransactionClient,
  ticketId: string,
  actorId: string,
  context: Context,
) {
  if (!context.destinations.length) return [];
  return db.ticketGithubIssueAttempt.findMany({
    where: {
      ticketId,
      actorId,
      number: null,
      rejected: false,
      linkedAt: null,
      OR: context.destinations.map(({ deliveryId, repository, target }) => ({
        deliveryId,
        repository,
        organizationId: target.organizationId,
        serviceDeskId: target.serviceDeskId,
      })),
      AND: {
        OR: [
          { uncertainAt: { not: null } },
          { createdAt: { lte: new Date(Date.now() - abandonedAfterMs) } },
        ],
      },
    },
    select: {
      requestId: true,
      deliveryId: true,
      repository: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  });
}

export function unavailableAttempt() {
  return new ConflictException(
    'A tentativa não está disponível para conferência. Atualize os vínculos.',
  );
}

export async function reconcileAttempt(
  tx: Prisma.TransactionClient,
  attempt: {
    ticketId: string;
    actorId: string;
    deliveryId: string;
    requestId: string;
    repository: string;
  },
  target: NonNullable<ReturnType<typeof issueTarget>>,
  number: number | null,
) {
  const { ticketId, actorId, deliveryId, requestId, repository } = attempt;
  // Valide também no UPDATE para não substituir uma resposta recebida entre
  // a consulta e a confirmação. Não exclua o requestId após o cancelamento.
  try {
    const changed = await tx.$executeRaw`
      UPDATE "TicketGithubIssueAttempt"
      SET "number"=${number}::integer, "rejected"=${number === null},
          "linkedAt"=CASE WHEN ${number !== null} THEN CURRENT_TIMESTAMP ELSE NULL END
      WHERE "ticketId"=${ticketId} AND "requestId"=${requestId}::uuid
        AND "actorId"=${actorId} AND "deliveryId"=${deliveryId} AND "repository"=${repository}
        AND "organizationId"=${target.organizationId} AND "serviceDeskId"=${target.serviceDeskId}
        AND "number" IS NULL AND NOT "rejected" AND "linkedAt" IS NULL
        AND ("uncertainAt" IS NOT NULL OR "createdAt" <= CURRENT_TIMESTAMP - INTERVAL '2 minutes')
    `;
    if (changed !== 1) throw unavailableAttempt();
  } catch (error) {
    // O índice parcial protege também contra reconciliações de outro chamado.
    if (duplicateIssue.safeParse(error).success) throw unavailableAttempt();
    throw error;
  }
}

export async function markLinked(
  tx: Prisma.TransactionClient,
  identity: { ticketId: string; repository: string; number: number },
  deliveryId: string,
  privateTarget: ReturnType<typeof issueTarget>,
) {
  const { ticketId, repository, number } = identity;
  // A reserva e o vínculo são confirmados juntos. Uma divergência de entrega
  // desfaz a atualização e desvincular mais tarde não reabre a pendência.
  const pending = await tx.$queryRaw<
    {
      deliveryId: string;
      organizationId: string | null;
      serviceDeskId: string | null;
    }[]
  >`
          UPDATE "TicketGithubIssueAttempt" SET "linkedAt" = CURRENT_TIMESTAMP
            WHERE "ticketId" = ${ticketId} AND "repository" = ${repository}
              AND "number" = ${number} AND "deliveryId" IS NOT NULL AND "linkedAt" IS NULL
          RETURNING "deliveryId", "organizationId", "serviceDeskId"
        `;
  if (
    pending.some(
      (row) =>
        row.deliveryId !== deliveryId ||
        (privateTarget &&
          (row.organizationId !== privateTarget.organizationId ||
            row.serviceDeskId !== privateTarget.serviceDeskId)),
    )
  )
    throw staleDelivery();
}

export async function pendingIssues(
  db: Prisma.TransactionClient,
  ticketId: string,
  context: Context,
  repositories: string[],
) {
  if (!context.destinations.length) return [];
  return db.ticketGithubIssueAttempt.findMany({
    where: {
      ticketId,
      linkedAt: null,
      rejected: false,
      number: { not: null },
      OR: context.destinations.map(({ deliveryId, repository, target }) => ({
        deliveryId,
        repository,
        ...(!repositories.includes(repository) && {
          organizationId: target.organizationId,
          serviceDeskId: target.serviceDeskId,
        }),
      })),
    },
    select: { deliveryId: true, repository: true, number: true },
    orderBy: { createdAt: 'asc' },
  });
}
