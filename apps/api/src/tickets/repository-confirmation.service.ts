import { isDeepStrictEqual } from 'node:util';
import {
  Prisma,
  RepositoryPreview,
  RepositoryReservation,
} from '@prisma/client';
import { z } from 'zod';
import { destinationTarget } from './technical-deliveries.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { GithubDestinations } from './github-destinations';
import { RepositoryCreationAccess } from './repository-creation-access';
import { RepositoryPreviewService } from './repository-preview.service';
import { RepositoryReservationService } from './repository-reservation.service';
import { TicketGithubLinksService } from './ticket-github-links.service';

const confirmation = z.strictObject({ confirmationId: z.uuid() });
const pending = { pending: true } as const;
type RequestScope = {
  ticketId: string;
  deliveryId: string;
  user: CurrentUserPayload;
  confirmationId: string;
};

function stale() {
  return new ConflictException(
    'Confirmação indisponível ou desatualizada. Consulte os destinos novamente.',
  );
}

function assertScope(
  snapshot: RepositoryPreview | RepositoryReservation,
  scope: RequestScope,
) {
  const confirmationId =
    'confirmationId' in snapshot ? snapshot.confirmationId : snapshot.id;
  if (
    confirmationId !== scope.confirmationId ||
    snapshot.userId !== scope.user.id ||
    snapshot.deliveryId !== scope.deliveryId ||
    snapshot.ticketId !== scope.ticketId
  )
    throw stale();
}

async function localDestination(
  db: Prisma.TransactionClient,
  snapshot: RepositoryReservation | RepositoryPreview,
) {
  const current = await destinationTarget(
    db,
    snapshot.ticketId,
    snapshot.deliveryId,
  );
  if (
    current.serviceDeskId !== snapshot.serviceDeskId ||
    current.organizationId !== snapshot.organizationId ||
    current.typeId !== snapshot.typeId ||
    current.type.templateRepository !== snapshot.template ||
    current.repositoryName !== snapshot.name
  )
    throw stale();
  if (
    current.saved &&
    (current.saved.owner !== snapshot.owner ||
      current.saved.repository !== snapshot.name)
  )
    throw stale();
  return current.saved;
}

@Injectable()
export class RepositoryConfirmationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RepositoryCreationAccess,
    private readonly previews: RepositoryPreviewService,
    private readonly reservations: RepositoryReservationService,
    private readonly github: GithubDestinations,
    private readonly links: TicketGithubLinksService,
  ) {}
  async confirm(
    ticketId: string,
    deliveryId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    const parsed = confirmation.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        'Informe somente o identificador da confirmação.',
      );
    const { confirmationId } = parsed.data;
    const scope = { ticketId, deliveryId, user, confirmationId };
    await this.access.assertAllowed(ticketId, user);
    // A reserva sobrevive à limpeza de prévias. Repetições não passam pelo envio.
    const existing = await this.reservations.findByConfirmation(confirmationId);
    if (existing) return this.resume(existing, scope);
    try {
      return await this.start(scope);
    } catch (error) {
      // Outro clique pode ter criado o destino durante a inspeção deste pedido.
      if (!(error instanceof ConflictException)) throw error;
      const concurrent =
        await this.reservations.findByConfirmation(confirmationId);
      if (!concurrent) throw error;
      await this.access.assertAllowed(ticketId, user);
      return this.resume(concurrent, scope);
    }
  }

  private async start(scope: RequestScope) {
    const { ticketId, deliveryId, user, confirmationId } = scope;
    const preview = await this.prisma.repositoryPreview.findUnique({
      where: { id: confirmationId },
    });
    if (!preview || preview.expiresAt.getTime() <= Date.now()) throw stale();
    assertScope(preview, scope);
    if (await localDestination(this.prisma, preview)) throw stale();
    const send = await this.github.prepareCreation(preview);
    const current = await this.previews.inspect(ticketId, deliveryId, user);
    const { id, expiresAt, ...snapshot } = preview;
    if (!isDeepStrictEqual(current, snapshot)) throw stale();
    // A remoção usa o mesmo bloqueio do chamado. Não iniciar o envio antes do commit.
    const { acquired, reservation } = await this.links.write(
      ticketId,
      user,
      async (tx) => {
        if (await localDestination(tx, preview)) throw stale();
        return this.reservations.reserve(preview, tx);
      },
    );
    if (!acquired) return this.resume(reservation, scope);
    return this.finish(reservation, user, send);
  }

  private async resume(
    reservation: RepositoryReservation,
    scope: RequestScope,
  ) {
    assertScope(reservation, scope);
    const saved = await localDestination(this.prisma, reservation);
    if (reservation.state === 'linked') {
      if (!saved) throw stale();
      return saved;
    }
    return this.finish(reservation, scope.user, () =>
      this.github.reconcileCreation(reservation),
    );
  }

  private async finish(
    reservation: RepositoryReservation,
    user: CurrentUserPayload,
    resolveRemote: () => Promise<string | null>,
  ) {
    try {
      const remoteId = await resolveRemote();
      if (
        !remoteId ||
        (reservation.remoteId && reservation.remoteId !== remoteId)
      )
        return pending;
      await this.reservations.recordCreated(reservation.id, remoteId);
      await this.access.assertAllowed(reservation.ticketId, user);
      return await this.links.write(reservation.ticketId, user, async (tx) => {
        const saved = await localDestination(tx, reservation);
        const { ticketId, deliveryId, organizationId, typeId, owner, name } =
          reservation;
        if (!saved) {
          const updated = await tx.ticketTechnicalDelivery.updateMany({
            where: {
              id: deliveryId,
              ticketId,
              organizationId,
              typeId,
              repositoryName: name,
              githubOwner: null,
              githubRepository: null,
            },
            ['data']: { githubOwner: owner, githubRepository: name },
          });
          if (updated.count !== 1) throw stale();
        }
        await this.reservations.markLinked(reservation.id, tx);
        return { owner, repository: name };
      });
    } catch {
      // O GitHub pode ter criado o destino mesmo sem resposta. Nunca liberar a reserva.
      return pending;
    }
  }
}
