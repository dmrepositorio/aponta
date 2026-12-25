import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import {
  CurrentUser,
  CurrentUserPayload,
} from './decorators/current-user.decorator';
import { TicketGithubLinksService } from './ticket-github-links.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('MANAGE_JIRA_GITHUB_ISSUES')
@Controller('tickets/:id/github-links')
export class TicketGithubLinksController {
  constructor(private readonly links: TicketGithubLinksService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  read(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload) {
    return this.links.read(id, user);
  }

  @Post()
  create(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.links.create(id, body, user);
  }

  @Delete(':linkId')
  remove(
    @Param('id') id: string,
    @Param('linkId') linkId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.links.remove(id, linkId, user);
  }
}
