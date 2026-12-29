import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsArray, IsString, ValidateIf } from 'class-validator';
import { CreateServiceDeskDto } from './create-service-desk.dto';

export class UpdateServiceDeskDto extends PartialType(CreateServiceDeskDto) {
  @ApiPropertyOptional({
    type: [String],
    description:
      'Clientes ao iniciar a edição. Obrigatório ao substituir organizationIds, inclusive se a lista inicial for vazia.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  expectedOrganizationIds?: string[];
}
