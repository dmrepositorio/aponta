import { Injectable } from '@nestjs/common';
import { Prisma, RepositoryPreview } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
@Injectable()
export class RepositoryReservationService {
  constructor(private readonly prisma: PrismaService) {}
  async reserve(preview: RepositoryPreview) {
    return null;
  }
  async find(owner: string, name: string) {
    return null;
  }
  async findByConfirmation(confirmationId: string) {
    return null;
  }
  async recordCreated(id: string, remoteId: string): Promise<void> {}
  async markLinked(id: string, tx: Prisma.TransactionClient): Promise<void> {}
}
