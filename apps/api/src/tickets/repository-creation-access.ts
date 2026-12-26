import { Injectable } from '@nestjs/common';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { TicketGithubLinksService } from './ticket-github-links.service';

@Injectable()
export class RepositoryCreationAccess {
  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly permissions: PermissionsService,
    private readonly links: TicketGithubLinksService,
  ) {}

  async assertAllowed(
    ticketId: string,
    user: CurrentUserPayload,
  ): Promise<void> {}
}
