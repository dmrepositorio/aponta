import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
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

  async option(ticketId: string, user: CurrentUserPayload) {
    if (!this.flags.isEnabled('github-criar-repositorios')) return undefined;
    try {
      await this.assertAllowed(ticketId, user);
      return 'available' as const;
    } catch (error) {
      if (error instanceof ForbiddenException) return 'restricted' as const;
      throw error;
    }
  }
  async assertAllowed(
    ticketId: string,
    user: CurrentUserPayload,
  ): Promise<void> {
    if (
      !this.flags.isEnabled('github-criar-repositorios') ||
      !this.flags.isEnabled('github-destinos')
    ) {
      throw new ServiceUnavailableException(
        'Criação de repositórios indisponível.',
      );
    }
    if (!['ADMIN', 'AGENT_MASTER', 'AGENT'].includes(user.role))
      throw new ForbiddenException();

    // O guard legado pode liberar ADMIN e hasPermission aceita qualquer uma das chaves.
    const granted = await this.permissions.getEffectivePermissions(user.id);
    if (
      !granted.has('MANAGE_JIRA_GITHUB_ISSUES') ||
      !granted.has('CREATE_GITHUB_REPOSITORIES')
    ) {
      throw new ForbiddenException();
    }
    if (!(await this.links.management(ticketId, user)))
      throw new ForbiddenException();
  }
}
