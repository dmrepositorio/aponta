import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { GithubDestinations } from './github-destinations';
import { RepositoryCreationAccess } from './repository-creation-access';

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
    return null;
  }
}
