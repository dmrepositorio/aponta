import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsInt,
  Min,
  Max,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { DocumentType } from '@prisma/client';
import {
  BlankToUndefined,
  CNPJ_MESSAGE,
  CnpjDigitsOrUndefined,
} from './blank-document.transform';

export class CreateOrganizationDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @Matches(/^[a-z0-9]{1,32}$/, {
    message: 'Use de 1 a 32 letras ou números no acrônimo.',
  })
  acronym?: string | null;

  // DMTE-559: obrigatório, salvo cliente PF (CPF) que não informa CNPJ.
  @ValidateIf(
    (o) => o.documentType !== DocumentType.CPF || o.cnpj !== undefined,
  )
  @Matches(/^\d{14}$/, { message: CNPJ_MESSAGE })
  @CnpjDigitsOrUndefined()
  cnpj?: string;

  /** Tiflux-parity: documento único PF (CPF) além do CNPJ já existente (gap #1 do #49, issue #56). */
  @IsOptional()
  @IsString()
  @BlankToUndefined()
  cpf?: string;

  @IsOptional()
  @IsEnum(DocumentType)
  documentType?: DocumentType;

  @IsOptional()
  @IsString()
  municipalRegistration?: string;

  @IsOptional()
  @IsString()
  stateRegistration?: string;

  /** Tiflux-parity: ativar/inativar cliente (gap #5 do #49, issue #56). Default true via schema. */
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  /** Tiflux-parity: aba "Perfil do Cliente" (gap #6 do #49, issue #56). */
  @IsOptional()
  @IsString()
  serviceType?: string;

  @IsOptional()
  @IsString()
  healthStatus?: string;

  /** Tiflux-parity (#57): campos extras da aba "Informações" do cliente real. */
  @IsOptional()
  @IsString()
  workFolder?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  visibleToClients?: boolean;

  /** Tiflux-parity (#58): faturamento quarteirizado e preferências */
  @IsOptional()
  @IsBoolean()
  quarterlyBilling?: boolean;

  @IsOptional()
  @IsString()
  billingEmails?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  billingDueDay?: number;

  @IsOptional()
  @IsString()
  billingMethod?: string;

  @IsOptional()
  @IsString()
  billingNotes?: string;
}
