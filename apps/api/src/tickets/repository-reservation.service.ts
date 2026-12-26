import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, RepositoryPreview } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

function destinationKey(owner: string, name: string) {
  return { owner: owner.trim().toLowerCase(), name: name.trim().toLowerCase() };
}

@Injectable()
export class RepositoryReservationService {
  constructor(private readonly prisma: PrismaService) {}

  async reserve(preview: RepositoryPreview, tx: Prisma.TransactionClient) {
    const {
      id: confirmationId,
      expiresAt,
      owner,
      name,
      originalName,
      specialty,
      ...scope
    } = preview;
    if (expiresAt.getTime() <= Date.now())
      throw new ConflictException(
        'A prévia expirou. Consulte o destino novamente.',
      );
    const key = destinationKey(owner, name);
    // A restrição única arbitra a disputa entre chamados. Uma tentativa incerta
    // continua reservada mesmo depois que a prévia original expirar.
    const { count } = await tx.repositoryReservation.createMany({
      ['data']: [{ ...scope, ...key, confirmationId }],
      skipDuplicates: true,
    });
    const reservation = await tx.repositoryReservation.findUnique({
      where: { owner_name: key },
    });
    if (!reservation)
      throw new ConflictException('A confirmação não corresponde ao destino.');
    return { acquired: count === 1, reservation };
  }

  find(owner: string, name: string) {
    return this.prisma.repositoryReservation.findUnique({
      where: { owner_name: destinationKey(owner, name) },
    });
  }

  findByConfirmation(confirmationId: string) {
    return this.prisma.repositoryReservation.findUnique({
      where: { confirmationId },
    });
  }

  async recordCreated(id: string, remoteId: string): Promise<void> {
    if (!remoteId.trim())
      throw new ConflictException('Identificador remoto ausente.');
    const { count } = await this.prisma.repositoryReservation.updateMany({
      where: { id, state: 'pending', remoteId: null },
      ['data']: { state: 'created', remoteId },
    });
    if (count === 1) return;
    const current = await this.prisma.repositoryReservation.findUnique({
      where: { id },
      select: { remoteId: true },
    });
    if (current?.remoteId !== remoteId)
      throw new ConflictException('O repositório não corresponde à reserva.');
  }

  async markLinked(id: string, tx: Prisma.TransactionClient): Promise<void> {
    const { count } = await tx.repositoryReservation.updateMany({
      where: {
        id,
        state: { in: ['created', 'linked'] },
        remoteId: { not: null },
      },
      ['data']: { state: 'linked' },
    });
    if (count !== 1)
      throw new ConflictException(
        'Confirme a criação antes de concluir o vínculo.',
      );
  }
}
