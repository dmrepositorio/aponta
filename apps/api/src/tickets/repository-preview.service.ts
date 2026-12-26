import { isDeepStrictEqual } from 'node:util';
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

import {
  repositorySegment,
  technicalRepositoryName,
} from './technical-repository';
import { TicketGithubLinksService } from './ticket-github-links.service';

const previewRequest = z.strictObject({
  specialty: z
    .union([repositorySegment, z.string().trim().length(0)])
    .optional(),
});
const previewLifetimeMs = 10 * 60 * 1000;

@Injectable()
export class RepositoryPreviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RepositoryCreationAccess,
    private readonly github: GithubDestinations,
    private readonly links: TicketGithubLinksService,
  ) {}
  async preview(
    ticketId: string,
    deliveryId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    const parsed = previewRequest.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira a especialidade do repositório.');
    const scope = { userId: user.id, ticketId, deliveryId };
    await this.access.assertAllowed(ticketId, user);
    // Uma edição invalida a confirmação anterior mesmo quando o novo nome está ocupado.
    await this.links.write(ticketId, user, (tx) =>
      tx.repositoryPreview.deleteMany({ where: scope }),
    );
    const { prefix, acronym, ...snapshot } = await this.inspect(
      ticketId,
      deliveryId,
      user,
      parsed.data.specialty,
    );
    const now = new Date();
    const { id: confirmationId } = await this.links.write(
      ticketId,
      user,
      async (tx) => {
        const occupied = await tx.ticketTechnicalDelivery.findFirst({
          where: {
            ticketId,
            repositoryName: snapshot.name,
            id: { not: deliveryId },
          },
          select: { id: true },
        });
        const reserved = await tx.repositoryReservation.findFirst({
          where: {
            OR: [
              { deliveryId, state: { not: 'linked' } },
              { owner: snapshot.owner, name: snapshot.name },
            ],
          },
          select: { id: true },
        });
        if (occupied || reserved)
          throw new ConflictException(
            'Destino já utilizado ou reservado. Confira a especialidade.',
          );
        await tx.repositoryPreview.deleteMany({
          where: { OR: [scope, { expiresAt: { lte: now } }] },
        });
        return tx.repositoryPreview.create({
          ['data']: {
            ...snapshot,
            expiresAt: new Date(now.getTime() + previewLifetimeMs),
          },
          select: { id: true },
        });
      },
    );
    const { owner, name, template } = snapshot;
    return {
      owner,
      name,
      template,
      prefix,
      acronym,
      specialty: snapshot.specialty,
      private: true as const,
      confirmationId,
    };
  }

  async inspect(
    ticketId: string,
    deliveryId: string,
    user: CurrentUserPayload,
    requested?: string | null,
  ) {
    await this.access.assertAllowed(ticketId, user);
    const target = await destinationTarget(this.prisma, ticketId, deliveryId);
    if (target.saved)
      throw new ConflictException(
        'Confira o destino vinculado antes de criar um repositório.',
      );
    const template = target.type.templateRepository;
    if (!template)
      throw new ConflictException(
        'Peça ao administrador para configurar o modelo deste tipo de desenvolvimento.',
      );
    const specialty =
      requested === undefined ? target.specialty : requested || null;
    const { prefix } = target.type;
    const { acronym } = target;
    const name = technicalRepositoryName(
      prefix,
      acronym,
      specialty ?? undefined,
    );
    const { owner, installationId, templateId } =
      await this.github.inspectCreation({
        ...target,
        specialty,
        repositoryName: name,
      });

    // A consulta remota pode terminar depois da revogação do acesso ou da troca do cliente.
    await this.access.assertAllowed(ticketId, user);
    const current = await destinationTarget(this.prisma, ticketId, deliveryId);
    if (!isDeepStrictEqual(current, target))
      throw new ConflictException(
        'A entrega mudou. Consulte os destinos novamente.',
      );
    const {
      organizationId,
      serviceDeskId,
      typeId,
      repositoryName: originalName,
    } = target;
    return {
      prefix,
      acronym,
      specialty,
      originalName,
      userId: user.id,
      ticketId,
      deliveryId,
      organizationId,
      serviceDeskId,
      typeId,
      name,
      template,
      owner,
      templateId,
      installationId,
    };
  }
}
