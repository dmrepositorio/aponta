import {
  Body,
  Controller,
  Header,
  Res,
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
import { RepositoryConfirmationService } from './repository-confirmation.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('MANAGE_JIRA_GITHUB_ISSUES')
@Controller('tickets/:id/technical-deliveries/:deliveryId/repository')
export class RepositoryConfirmationController {
  constructor(private readonly confirmations: RepositoryConfirmationService) {}

  @Post('confirm')
  @Header('Cache-Control', 'private, no-store')
  async confirm(
    @Param('id') ticketId: string,
    @Param('deliveryId') deliveryId: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
    @Res({ passthrough: true }) response: { status(code: number): unknown },
  ) {
    const result = await this.confirmations.confirm(
      ticketId,
      deliveryId,
      body,
      user,
    );
    response.status('pending' in result ? 202 : 200);
    return result;
  }
}
