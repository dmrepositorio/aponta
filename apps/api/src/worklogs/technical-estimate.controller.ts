import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsString, Max, MaxLength, Min } from 'class-validator';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { JwtOrTokenAuthGuard } from '../auth/guards/jwt-or-token-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import {
  CurrentUser,
  CurrentUserPayload,
} from '../tickets/decorators/current-user.decorator';
import { TechnicalEstimateService } from './technical-estimate.service';

export class InitialTechnicalEstimateDto {
  @IsInt()
  @Min(1)
  @Max(525600)
  minutes!: number;
}

export class ReviseTechnicalEstimateDto extends InitialTechnicalEstimateDto {
  @IsString()
  @MaxLength(2000)
  reason!: string;
}

@Controller('tickets/:ticketId/technical-estimate')
@UseGuards(JwtOrTokenAuthGuard, PermissionsGuard)
@RequirePermission('CREATE_EDIT_WORKLOGS')
export class TechnicalEstimateController {
  constructor(private readonly estimates: TechnicalEstimateService) {}

  @Get()
  read(@Param('ticketId') id: string, @CurrentUser() user: CurrentUserPayload) {
    return this.estimates.read(id, user);
  }

  @Post()
  create(
    @Param('ticketId') id: string,
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: InitialTechnicalEstimateDto,
  ) {
    return this.estimates.create(id, user, dto.minutes);
  }

  @Post('revisions')
  revise(
    @Param('ticketId') id: string,
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: ReviseTechnicalEstimateDto,
  ) {
    return this.estimates.revise(id, user, dto.minutes, dto.reason);
  }
}
