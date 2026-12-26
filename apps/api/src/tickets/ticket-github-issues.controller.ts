import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import {
  CurrentUser,
  CurrentUserPayload,
} from './decorators/current-user.decorator';
import { TicketGithubIssuesService } from './ticket-github-issues.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('MANAGE_JIRA_GITHUB_ISSUES')
@Controller('tickets/:id/github-issues')
export class TicketGithubIssuesController {
  constructor(private readonly issues: TicketGithubIssuesService) {}
  @Post('reconcile')
  reconcile(
    @Param('id') ticketId: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.issues.reconcile(ticketId, body, user);
  }

  @Post()
  create(
    @Param('id') ticketId: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.issues.create(ticketId, body, user);
  }
}
