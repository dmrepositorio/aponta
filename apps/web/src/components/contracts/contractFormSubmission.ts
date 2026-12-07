import type {
  Contract,
  ContractInput,
  ContractOrganization,
} from '../../hooks/useContracts';
import { brasiliaDayStartIso } from '../../lib/billingTime';
import { commercialModalities } from './contractLabels';
import { contractValidityDay, nextCivilDay } from './contractValidityDays';
import type { ContractFormFields } from './useContractFormFields';

const contractFormMinutes = (hours: string) =>
  hours === '' ? null : Math.round(Number(hours) * 60);

function contractBasicProblem(fields: ContractFormFields): string {
  const { organizationId, startsAt, endsAt, hours, estimate } = fields;
  if (!organizationId) {
    return 'Selecione a empresa.';
  }
  if (startsAt && endsAt && startsAt > endsAt) {
    return 'O fim da vigência deve ser igual ou posterior ao início.';
  }
  if (
    [hours, estimate]
      .filter((v) => v !== '')
      .some((v) => !Number.isFinite(Number(v)) || Number(v) < 0)
  ) {
    return 'Informe valores não negativos e válidos.';
  }
  return '';
}

function contractAllowanceProblem(fields: ContractFormFields): string {
  const { type, approved, hours } = fields;
  const minutes = contractFormMinutes(hours);
  if (
    (type === 'HOURS_LIMIT' || type === 'MONTHLY_HOURS') &&
    (approved || type === 'HOURS_LIMIT' || hours !== '') &&
    (minutes == null ||
      minutes < 0 ||
      (type === 'HOURS_LIMIT' && minutes === 0) ||
      !Number.isSafeInteger(minutes))
  ) {
    return type === 'HOURS_LIMIT'
      ? 'Informe uma franquia mensal maior que zero.'
      : 'Informe uma franquia mensal não negativa.';
  }
  return '';
}

function contractApprovalProblem(
  fields: ContractFormFields,
  desks: NonNullable<ContractOrganization['serviceDesks']>,
): string {
  const {
    type,
    approved,
    startsAt,
    serviceDeskIds,
    scope,
    price,
    estimate,
    monthly,
    rate,
    hourly,
  } = fields;
  if (
    approved &&
    (!commercialModalities[type] || !startsAt || !serviceDeskIds.length)
  ) {
    return 'Para aprovar, escolha uma modalidade atual, início da vigência e ao menos uma mesa vinculada à empresa.';
  }
  if (
    approved &&
    serviceDeskIds.some((id) => !desks.some((desk) => desk.id === id))
  ) {
    return 'Remova as mesas que não estão mais vinculadas à empresa antes de aprovar.';
  }
  if (
    approved &&
    ((type === 'FIXED_PROJECT' &&
      (!scope.trim() || price == null || !estimate || Number(estimate) <= 0)) ||
      (type === 'MONTHLY_HOURS' && (monthly == null || rate == null)) ||
      (type === 'HOURLY' && hourly == null))
  ) {
    return 'Complete as condições comerciais da modalidade antes de aprovar.';
  }
  return '';
}

/** Primeira pendência que impede salvar, na ordem em que o usuário a vê; texto vazio quando não há. */
export const contractFormProblem = (
  fields: ContractFormFields,
  desks: NonNullable<ContractOrganization['serviceDesks']>,
) =>
  contractBasicProblem(fields) ||
  contractAllowanceProblem(fields) ||
  contractApprovalProblem(fields, desks);

function contractValidityInput(fields: ContractFormFields, c?: Contract) {
  const { startsAt, endsAt, adjustmentDate } = fields;
  return {
    startsAt:
      startsAt === contractValidityDay(c?.startsAt)
        ? (c?.startsAt ?? null)
        : startsAt
          ? brasiliaDayStartIso(startsAt)
          : null,
    endsAt:
      endsAt === contractValidityDay(c?.endsAt, true)
        ? (c?.endsAt ?? null)
        : endsAt
          ? brasiliaDayStartIso(nextCivilDay(endsAt))
          : null,
    adjustmentDate:
      adjustmentDate === (c?.adjustmentDate?.slice(0, 10) || '')
        ? (c?.adjustmentDate ?? null)
        : adjustmentDate || null,
  };
}

/** Conteúdo enviado à API; as datas que o usuário não mudou voltam como vieram. */
export function buildContractInput(
  fields: ContractFormFields,
  c?: Contract,
): ContractInput {
  const {
    name,
    organizationId,
    type,
    active,
    approved,
    serviceDeskIds,
    scope,
    price,
    estimate,
    monthly,
    hourly,
    effectiveDay,
    hours,
    rate,
  } = fields;
  const minutes = contractFormMinutes(hours);
  return {
    name: name.trim() || null,
    organizationId,
    type,
    active,
    approved,
    serviceDeskIds,
    scope: type === 'FIXED_PROJECT' ? scope.trim() : null,
    fixedPriceCents: type === 'FIXED_PROJECT' ? price : null,
    estimatedMinutes:
      type === 'FIXED_PROJECT' && estimate !== ''
        ? Math.round(Number(estimate) * 60)
        : null,
    monthlyFeeCents: type === 'MONTHLY_HOURS' ? monthly : null,
    hourlyRateCents: type === 'HOURLY' ? hourly : null,
    ...(effectiveDay
      ? { conditionsEffectiveAt: brasiliaDayStartIso(effectiveDay) }
      : {}),
    ...contractValidityInput(fields, c),
    includedMinutes: ['HOURS_LIMIT', 'MONTHLY_HOURS'].includes(type)
      ? minutes
      : null,
    // O campo legado em reais acompanha os centavos (divisão de inteiros: sem arredondar nada).
    monthlyValue: monthly === null ? null : monthly / 100,
    excessHourlyRateCents: rate,
  };
}
