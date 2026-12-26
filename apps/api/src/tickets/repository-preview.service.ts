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

const emptyRequest = z.strictObject({});
const previewLifetimeMs = 10 * 60 * 1000;

@Injectable()
export class RepositoryPreviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RepositoryCreationAccess,
    private readonly github: GithubDestinations,
  ) {}
  async preview(
    ticketId: string,
    deliveryId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    if (!emptyRequest.safeParse(body).success)
      throw new BadRequestException(
        'Envie apenas um objeto vazio para solicitar a prévia.',
      );
    const snapshot = await this.inspect(ticketId, deliveryId, user);
    const now = new Date();
    await this.prisma.repositoryPreview.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    const { id: confirmationId } = await this.prisma.repositoryPreview.create({
      ['data']: {
        ...snapshot,
        expiresAt: new Date(now.getTime() + previewLifetimeMs),
      },
      select: { id: true },
    });
    const { owner, name, template } = snapshot;
    return { owner, name, template, private: true as const, confirmationId };
  }

  async inspect(
    ticketId: string,
    deliveryId: string,
    user: CurrentUserPayload,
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
    const { owner, installationId, templateId } =
      await this.github.inspectCreation(target);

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
      repositoryName: name,
    } = target;
    return {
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
