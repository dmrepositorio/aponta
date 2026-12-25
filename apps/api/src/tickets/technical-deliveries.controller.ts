import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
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
import { TechnicalDeliveriesService } from './technical-deliveries.service';
import { DevelopmentTypesService } from './development-types.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('MANAGE_JIRA_GITHUB_ISSUES')
@Controller('tickets/:id/technical-deliveries')
export class TechnicalDeliveriesController {
  constructor(private readonly deliveries: TechnicalDeliveriesService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  read(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload) {
    return this.deliveries.read(id, user);
  }
  @Post()
  create(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.deliveries.create(id, body, user);
  }
  @Post(':deliveryId/destination')
  @Header('Cache-Control', 'private, no-store')
  destination(
    @Param('id') id: string,
    @Param('deliveryId') deliveryId: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.deliveries.destination(id, deliveryId, body, user);
  }
  @Delete(':deliveryId')
  remove(
    @Param('id') id: string,
    @Param('deliveryId') deliveryId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.deliveries.remove(id, deliveryId, user);
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('MANAGE_JIRA_GITHUB_ISSUES')
@Controller('development-types')
export class DevelopmentTypesController {
  constructor(private readonly types: DevelopmentTypesService) {}
  @Post()
  create(@Body() body: unknown, @CurrentUser() user: CurrentUserPayload) {
    return this.types.save(user, body);
  }
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.types.save(user, body, id);
  }
}
