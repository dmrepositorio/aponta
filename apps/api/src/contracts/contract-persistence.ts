import { Contract, ContractType, Prisma } from '@prisma/client';
import { UpdateContractDto } from './dto/update-contract.dto';

// Saiu de contracts.service.ts (#631) para o service caber em 500 linhas: o que
// não guarda estado (relações carregadas, campos de condição e de financeiro,
// máscara e montagem dos dados gravados) não depende da injeção da classe.

export const CONTRACT_CONDITION_FIELDS = [
  'type',
  'includedMinutes',
  'hourlyRateCents',
  'excessHourlyRateCents',
  'monthlyFeeCents',
  'fixedPriceCents',
  'estimatedMinutes',
  'scope',
] as const;
export const CONTRACT_FINANCIAL_FIELDS = [
  'monthlyValue',
  'lastAmendmentValue',
  'adjustmentDate',
  'excessHourlyRateCents',
  'hourlyRateCents',
  'monthlyFeeCents',
  'fixedPriceCents',
] as const;
export const CONTRACT_RELATIONS = {
  organization: true,
  serviceDesks: { select: { id: true, name: true } },
  terms: { orderBy: { effectiveFrom: 'asc' as const } },
  lifecycleEvents: {
    orderBy: [{ effectiveFrom: 'asc' as const }, { createdAt: 'asc' as const }],
  },
};

export function maskContractFinancials<T extends Contract>(
  contract: T,
  canViewFinancials: boolean,
): T {
  if (!canViewFinancials) {
    const hide = (value: object) => ({
      ...value,
      ...Object.fromEntries(
        CONTRACT_FINANCIAL_FIELDS.map((field) => [field, null]),
      ),
    });
    const terms = (contract as T & { terms?: object[] }).terms;
    return {
      ...hide(contract),
      ...(terms ? { terms: terms.map(hide) } : {}),
    } as T;
  }
  return contract;
}

export function contractPersistenceData(dto: UpdateContractDto) {
  const {
    startsAt,
    endsAt,
    adjustmentDate,
    serviceDeskIds,
    conditionsEffectiveAt,
    ...rest
  } = dto;
  void serviceDeskIds;
  void conditionsEffectiveAt;
  return {
    ...rest,
    ...(startsAt !== undefined
      ? { startsAt: startsAt === null ? null : new Date(startsAt) }
      : {}),
    ...(endsAt !== undefined
      ? { endsAt: endsAt === null ? null : new Date(endsAt) }
      : {}),
    ...(adjustmentDate !== undefined
      ? {
          adjustmentDate:
            adjustmentDate === null ? null : new Date(adjustmentDate),
        }
      : {}),
  };
}

export function contractTermData(
  data: Partial<Contract>,
  ids: string[],
  effectiveFrom: Date,
  createdBy: string,
) {
  return {
    ...Object.fromEntries(
      CONTRACT_CONDITION_FIELDS.map((field) => [field, data[field] ?? null]),
    ),
    type: data.type ?? ContractType.FIXED_COVERAGE,
    approved: data.approved ?? false,
    active: data.active ?? true,
    startsAt: data.startsAt ?? null,
    endsAt: data.endsAt ?? null,
    serviceDeskIds: [...ids].sort(),
    effectiveFrom,
    createdBy,
  } as Prisma.ContractTermCreateWithoutContractInput;
}

export function contractLifecycleData(
  data: Partial<Contract>,
  effectiveFrom: Date,
  createdBy: string,
) {
  return {
    approved: data.approved ?? false,
    active: data.active ?? true,
    startsAt: data.startsAt ?? null,
    endsAt: data.endsAt ?? null,
    effectiveFrom,
    createdBy,
  };
}
