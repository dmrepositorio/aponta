import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  CurrentUser,
  CurrentUserPayload,
} from './decorators/current-user.decorator';
import { TicketAcceptanceService } from './ticket-acceptance.service';

// O token de integração não comprova a presença do solicitante.
@UseGuards(JwtAuthGuard)
@Controller('tickets/:id/acceptance')
export class TicketAcceptanceController {
  constructor(private readonly acceptance: TicketAcceptanceService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  read(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload) {
    return this.acceptance.read(id, user);
  }

  @Post()
  create(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.acceptance.create(id, body, user);
  }

  @Post(':requestId/confirm')
  confirm(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.acceptance.confirm(id, requestId, body, user);
  }

  @Post(':requestId/cancel')
  cancel(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.acceptance.cancel(id, requestId, body, user);
  }
}
