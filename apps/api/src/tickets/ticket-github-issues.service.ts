import { optionalDeliveryId } from './ticket-github-link-input';
import {
  assertIssueActor,
  staleDelivery,
  type issueTarget,
} from './issue-delivery';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { GithubIssuePublisher } from './github-issue-publisher';
import { TicketGithubLinksService } from './ticket-github-links.service';

const reviewedText = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((value) => value === value.trim() && !value.includes('\0'));
const issueInput = z.strictObject({
  repository: reviewedText(140),
  deliveryId: optionalDeliveryId,
  title: reviewedText(256).refine((value) => !/[\r\n]/.test(value)),
  body: reviewedText(10000),
  confirmed: z.literal(true),
  requestId: z.uuid(),
});
type Attempt = {
  ticketId: string;
  deliveryId?: string;
  actorId: string;
  requestId: string;
  repository: string;
  contentHash: string;
};

function uncertain() {
  return new ConflictException(
    'Solicitação já registrada. Confira o GitHub antes de tentar novamente.',
  );
}
function unavailable() {
  return new ServiceUnavailableException('Integração com GitHub indisponível.');
}

@Injectable()
export class TicketGithubIssuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: TicketGithubLinksService,
    private readonly publisher: GithubIssuePublisher,
    private readonly permissions: PermissionsService,
    private readonly flags: FeatureFlagsService,
  ) {}

  reconcile(ticketId: string, body: unknown, user: CurrentUserPayload) {
    return this.links.reconcile(ticketId, body, user);
  }

  async create(ticketId: string, body: unknown, user: CurrentUserPayload) {
    if (!this.flags.isEnabled('github-criar-issue')) throw unavailable();
    const parsed = issueInput.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        'Confira o destino, o título, a descrição e a confirmação.',
      );
    const {
      deliveryId,
      repository,
      requestId,
      title,
      body: description,
    } = parsed.data;
    const access = await this.links.read(ticketId, user);
    if (!access.canManage) throw new ForbiddenException();
    const scoped = !access.repositories.includes(repository);
    if (
      scoped &&
      (!deliveryId || !this.flags.isEnabled('github-issues-por-entrega'))
    )
      throw new BadRequestException('Repositório não permitido.');
    if (access.requiresDelivery && !deliveryId)
      throw new BadRequestException('Selecione uma entrega técnica.');
    if (
      deliveryId &&
      !access.issueDestinations.some(
        (row) => row.deliveryId === deliveryId && row.repository === repository,
      )
    )
      throw staleDelivery();
    const attempt = {
      deliveryId,
      ticketId,
      actorId: user.id,
      requestId,
      repository,
      contentHash: createHash('sha256')
        .update(JSON.stringify([title, description]))
        .digest('hex'),
    };
    const privateTarget = scoped
      ? await this.links.verifyDestination(
          ticketId,
          repository,
          deliveryId,
          access.repositories,
        )
      : null;
    if (scoped && !privateTarget) throw staleDelivery();
    const previous = await this.previousResult(attempt, privateTarget);
    if (previous) return previous;
    if (!access.canCreate) throw unavailable();

    // O token e o POST ficam fora da transação. A reserva precisa estar
    // confirmada antes do envio, inclusive se o processo cair logo depois.
    const target =
      privateTarget ??
      (await this.links.verifyDestination(
        ticketId,
        repository,
        deliveryId,
        access.repositories,
      ));
    const publish = await this.publisher.prepare(repository);
    await this.reserve(attempt, user, target);
    let number: number;
    try {
      number = await publish(title, description);
    } catch (error) {
      if (error instanceof BadGatewayException)
        await this.recordOutcome(attempt, null);
      else await this.markUncertain(attempt);
      throw error;
    }
    await this.recordOutcome(attempt, number);
    try {
      await this.links.create(
        ticketId,
        {
          url: `https://github.com/${repository}/issues/${number}`,
          ...(deliveryId && { deliveryId }),
        },
        user,
      );
      return { number, linked: true };
    } catch {
      // O efeito externo já ocorreu. Preserve o número para associação manual.
      return { number, linked: false };
    }
  }

  private async previousResult(
    attempt: Attempt,
    privateTarget: ReturnType<typeof issueTarget>,
  ) {
    const { ticketId, actorId, requestId, repository, contentHash } = attempt;
    const previous = await this.prisma.ticketGithubIssueAttempt.findUnique({
      where: { requestId },
    });
    if (!previous) return null;
    if (
      previous.actorId !== actorId ||
      (privateTarget &&
        (previous.organizationId !== privateTarget.organizationId ||
          previous.serviceDeskId !== privateTarget.serviceDeskId)) ||
      previous.ticketId !== ticketId ||
      previous.repository !== repository ||
      (previous.deliveryId ?? null) !== (attempt.deliveryId ?? null) ||
      previous.contentHash !== contentHash
    )
      throw uncertain();
    if (previous.rejected)
      throw new BadGatewayException('O GitHub recusou a publicação.');
    if (!previous.number) throw uncertain();
    const linked = await this.prisma.ticketGithubLink.findFirst({
      where: {
        ticketId,
        repository,
        deliveryId: attempt.deliveryId ?? null,
        kind: 'ISSUE',
        number: previous.number,
      },
      select: { id: true },
    });
    return { number: previous.number, linked: Boolean(linked) };
  }

  private async reserve(
    attempt: Attempt,
    user: CurrentUserPayload,
    target: ReturnType<typeof issueTarget>,
  ) {
    const { ticketId, actorId, requestId, repository, contentHash } = attempt;
    try {
      await this.links.write(ticketId, user, async (tx, repositories) => {
        if (!this.flags.isEnabled('github-criar-issue')) throw unavailable();
        if (!target && !repositories.includes(repository))
          throw new ForbiddenException();
        await this.links.recheckDestination(
          tx,
          ticketId,
          repository,
          attempt.deliveryId,
          repositories,
          target,
        );
        // Somente chamados avulsos preservam o acesso legado do ADMIN.
        const legacyAdmin =
          !attempt.deliveryId &&
          user.role === 'ADMIN' &&
          !this.flags.isRbacPermissionOnly();
        await assertIssueActor(tx, user, this.permissions, legacyAdmin);
        const reserved = await tx.$executeRaw`
         INSERT INTO "TicketGithubIssueAttempt" ("requestId","ticketId","actorId","repository","deliveryId","organizationId","serviceDeskId","contentHash")
         VALUES (${requestId}::uuid,${ticketId},${actorId},${repository},${attempt.deliveryId ?? null},${target?.organizationId ?? null},${target?.serviceDeskId ?? null},${contentHash})
         ON CONFLICT ("requestId") DO NOTHING
       `;
        if (reserved !== 1) throw uncertain();
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw unavailable();
    }
  }

  private async markUncertain(attempt: Attempt) {
    if (!attempt.deliveryId) return;
    try {
      await this.prisma.$executeRaw`
        UPDATE "TicketGithubIssueAttempt" SET "uncertainAt"=CURRENT_TIMESTAMP
        WHERE "requestId"=${attempt.requestId}::uuid AND "actorId"=${attempt.actorId}
          AND "ticketId"=${attempt.ticketId} AND "deliveryId"=${attempt.deliveryId}
          AND "number" IS NULL AND NOT "rejected" AND "linkedAt" IS NULL
      `;
    } catch {
      // Uma queda do banco deixa a reserva recuperável após a janela de abandono.
    }
  }

  private async recordOutcome(attempt: Attempt, number: number | null) {
    // Nunca apague a reserva diante de uma falha de persistência. Se o banco
    // estiver fora do ar, novas tentativas continuam bloqueadas pelo requestId.
    // Uma nova tentativa de persistência local nunca refaz o POST remoto.
    for (let retry = 0; retry < 2; retry++)
      try {
        await this.prisma.$executeRaw`
       UPDATE "TicketGithubIssueAttempt" SET "number" = ${number}::integer, "rejected" = ${number === null}
       WHERE "requestId" = ${attempt.requestId}::uuid AND "actorId" = ${attempt.actorId}
         AND "number" IS NULL AND NOT "rejected"
     `;
        return;
      } catch {
        if (retry === 1) await this.markUncertain(attempt);
      }
  }
}
