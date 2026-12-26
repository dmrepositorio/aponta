import {
  Body,
  Controller,
  Header,
  HttpCode,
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
import { RepositoryPreviewService } from './repository-preview.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('MANAGE_JIRA_GITHUB_ISSUES')
@Controller('tickets/:id/technical-deliveries/:deliveryId/repository')
export class RepositoryCreationController {
  constructor(private readonly previews: RepositoryPreviewService) {}

  @Post('preview')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  preview(
    @Param('id') ticketId: string,
    @Param('deliveryId') deliveryId: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.previews.preview(ticketId, deliveryId, body, user);
  }
}
