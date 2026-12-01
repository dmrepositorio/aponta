import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Contract, ContractType, Prisma } from '@prisma/client';

// Saiu de contracts.service.ts (#631) para o service caber em 500 linhas. As
// validações de mesas e de aprovação recebem o cliente da transação (`db`) do
// chamador, então continuam dentro da mesma transação e dos mesmos FOR UPDATE.

export function validateContractFields(
  data: Omit<Partial<Contract>, 'startsAt' | 'endsAt' | 'adjustmentDate'> & {
    startsAt?: string | Date | null;
    endsAt?: string | Date | null;
    adjustmentDate?: string | Date | null;
  },
) {
  if (
    data.organizationId !== undefined &&
    (typeof data.organizationId !== 'string' || !data.organizationId.trim())
  ) {
    throw new BadRequestException('Organização inválida');
  }
  if (data.active !== undefined && typeof data.active !== 'boolean')
    throw new BadRequestException('Ativo deve ser booleano');
  if (data.approved !== undefined && typeof data.approved !== 'boolean')
    throw new BadRequestException('Aprovação deve ser booleana');
  if (
    data.scope != null &&
    (typeof data.scope !== 'string' || data.scope.length > 20000)
  )
    throw new BadRequestException('Escopo inválido');
  if (
    data.type !== undefined &&
    !Object.values(ContractType).includes(data.type)
  )
    throw new BadRequestException('Modalidade inválida');
  if (
    data.name !== undefined &&
    data.name !== null &&
    (typeof data.name !== 'string' ||
      !data.name.trim() ||
      data.name.length > 200)
  ) {
    throw new BadRequestException('Nome deve conter entre 1 e 200 caracteres');
  }
  for (const field of [
    'includedMinutes',
    'excessHourlyRateCents',
    'hoursLimit',
    'hourlyRateCents',
    'monthlyFeeCents',
    'fixedPriceCents',
    'estimatedMinutes',
  ] as const) {
    const value = data[field];
    if (
      value != null &&
      (!Number.isSafeInteger(value) || value < 0 || value > 2147483647)
    ) {
      throw new BadRequestException(
        `${field} deve ser um inteiro não negativo`,
      );
    }
  }
  for (const field of ['monthlyValue', 'lastAmendmentValue'] as const) {
    const value = data[field];
    if (value != null && (!Number.isFinite(value) || value < 0))
      throw new BadRequestException(`${field} deve ser não negativo`);
  }
  for (const field of ['startsAt', 'endsAt', 'adjustmentDate'] as const) {
    if (
      data[field] != null &&
      !Number.isFinite(new Date(data[field]).getTime())
    )
      throw new BadRequestException('Data inválida');
  }
  if (
    data.startsAt != null &&
    data.endsAt != null &&
    new Date(data.startsAt) > new Date(data.endsAt)
  ) {
    throw new BadRequestException(
      'Início da vigência deve ser anterior ou igual ao término',
    );
  }
}

export async function validateContractDesks(
  db: Prisma.TransactionClient,
  organizationId: string,
  ids: string[],
) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length)
    throw new BadRequestException('Mesas inválidas ou duplicadas');
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    include: { serviceDesks: { select: { id: true } } },
  });
  if (!org) throw new NotFoundException('Organização não encontrada');
  const allowed = new Set(org.serviceDesks.map((desk) => desk.id));
  if (ids.some((id) => !allowed.has(id)))
    throw new BadRequestException(
      'Toda mesa do contrato deve estar explicitamente vinculada à empresa',
    );
}

export async function validateContractApproval(
  db: Prisma.TransactionClient,
  data: Partial<Contract>,
  ids: string[],
) {
  if (!data.approved) return;
  if (!data.startsAt || !ids.length)
    throw new BadRequestException(
      'Aprovação exige vigência inicial e mesas explícitas',
    );
  if (!['FIXED_PROJECT', 'MONTHLY_HOURS', 'HOURLY'].includes(data.type ?? ''))
    throw new BadRequestException(
      'Converta explicitamente a modalidade legada antes de aprovar',
    );
  const required =
    data.type === ContractType.HOURLY
      ? ['hourlyRateCents']
      : data.type === ContractType.MONTHLY_HOURS
        ? ['includedMinutes', 'monthlyFeeCents', 'excessHourlyRateCents']
        : ['fixedPriceCents', 'estimatedMinutes', 'scope'];
  for (const field of required) {
    const value = data[field as keyof Contract];
    if (value == null || (typeof value === 'string' && !value.trim()))
      throw new BadRequestException('Condição obrigatória: ' + field);
  }
  await validateContractDesks(db, data.organizationId!, ids);
}
