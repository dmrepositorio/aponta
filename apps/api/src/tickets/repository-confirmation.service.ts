import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { GithubDestinations } from './github-destinations';
import { RepositoryCreationAccess } from './repository-creation-access';
import { RepositoryPreviewService } from './repository-preview.service';
import { RepositoryReservationService } from './repository-reservation.service';
import { TicketGithubLinksService } from './ticket-github-links.service';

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
    return null;
  }
}
