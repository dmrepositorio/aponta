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
  title: reviewedText(256).refine((value) => !/[\r\n]/.test(value)),
  body: reviewedText(10000),
  confirmed: z.literal(true),
  requestId: z.uuid(),
});
type Attempt = {
  ticketId: string;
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

  async create(ticketId: string, body: unknown, user: CurrentUserPayload) {
    if (!this.flags.isEnabled('github-criar-issue')) throw unavailable();
    const parsed = issueInput.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        'Confira o destino, o título, a descrição e a confirmação.',
      );
    const { repository, requestId, title, body: description } = parsed.data;
    const access = await this.links.read(ticketId, user);
    if (!access.canManage) throw new ForbiddenException();
    if (!access.repositories.includes(repository))
      throw new BadRequestException('Repositório não permitido.');
    const attempt = {
      ticketId,
      actorId: user.id,
      requestId,
      repository,
      contentHash: createHash('sha256')
        .update(JSON.stringify([title, description]))
        .digest('hex'),
    };
    const previous = await this.previousResult(attempt);
    if (previous) return previous;
    if (!access.canCreate) throw unavailable();

    // O token e o POST ficam fora da transação. A reserva precisa estar
    // confirmada antes do envio, inclusive se o processo cair logo depois.
    const publish = await this.publisher.prepare(repository);
    await this.reserve(attempt, user);
    let number: number;
    try {
      number = await publish(title, description);
    } catch (error) {
      if (error instanceof BadGatewayException)
        await this.recordOutcome(attempt, null);
      throw error;
    }
    await this.recordOutcome(attempt, number);
    try {
      await this.links.create(
        ticketId,
        { url: `https://github.com/${repository}/issues/${number}` },
        user,
      );
      return { number, linked: true };
    } catch {
      // O efeito externo já ocorreu. Preserve o número para associação manual.
      return { number, linked: false };
    }
  }

  private async previousResult(attempt: Attempt) {
    const { ticketId, actorId, requestId, repository, contentHash } = attempt;
    const previous = await this.prisma.ticketGithubIssueAttempt.findUnique({
      where: { requestId },
    });
    if (!previous) return null;
    if (
      previous.actorId !== actorId ||
      previous.ticketId !== ticketId ||
      previous.repository !== repository ||
      previous.contentHash !== contentHash
    )
      throw uncertain();
    if (previous.rejected)
      throw new BadGatewayException('O GitHub recusou a publicação.');
    if (!previous.number) throw uncertain();
    const linked = await this.prisma.ticketGithubLink.findFirst({
      where: { ticketId, repository, kind: 'ISSUE', number: previous.number },
      select: { id: true },
    });
    return { number: previous.number, linked: Boolean(linked) };
  }

  private async reserve(attempt: Attempt, user: CurrentUserPayload) {
    const { ticketId, actorId, requestId, repository, contentHash } = attempt;
    try {
      await this.links.write(ticketId, user, async (tx, repositories) => {
        if (!this.flags.isEnabled('github-criar-issue')) throw unavailable();
        if (!repositories.includes(repository)) throw new ForbiddenException();
        const current = await tx.user.findUnique({
          where: { id: actorId },
          select: { active: true, role: true, organizationId: true },
        });
        if (
          !current?.active ||
          current.role !== user.role ||
          (current.organizationId ?? null) !== (user.organizationId ?? null)
        )
          throw new ForbiddenException();
        const legacyAdmin =
          user.role === 'ADMIN' && !this.flags.isRbacPermissionOnly();
        if (
          !legacyAdmin &&
          !(await this.permissions.hasPermission(
            actorId,
            'MANAGE_JIRA_GITHUB_ISSUES',
          ))
        )
          throw new ForbiddenException();
        const reserved = await tx.$executeRaw`
         INSERT INTO "TicketGithubIssueAttempt" ("requestId","ticketId","actorId","repository","contentHash")
         VALUES (${requestId}::uuid,${ticketId},${actorId},${repository},${contentHash})
         ON CONFLICT ("requestId") DO NOTHING
       `;
        if (reserved !== 1) throw uncertain();
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw unavailable();
    }
  }

  private async recordOutcome(attempt: Attempt, number: number | null) {
    // Nunca apague a reserva diante de uma falha de persistência. Se o banco
    // estiver fora do ar, novas tentativas continuam bloqueadas pelo requestId.
    try {
      await this.prisma.$executeRaw`
       UPDATE "TicketGithubIssueAttempt" SET "number" = ${number}::integer, "rejected" = ${number === null}
       WHERE "requestId" = ${attempt.requestId}::uuid AND "actorId" = ${attempt.actorId}
         AND "number" IS NULL AND NOT "rejected"
     `;
    } catch {
      return;
    }
  }
}
