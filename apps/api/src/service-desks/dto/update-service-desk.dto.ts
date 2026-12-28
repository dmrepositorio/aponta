import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString } from 'class-validator';
import { CreateServiceDeskDto } from './create-service-desk.dto';

export class UpdateServiceDeskDto extends PartialType(CreateServiceDeskDto) {
  @ApiPropertyOptional({
    type: [String],
    description:
      'Clientes vinculados quando a edição começou. Se já mudaram, a gravação é recusada com 409.',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  expectedOrganizationIds?: string[];
}
