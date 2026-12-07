import { useEffect, useRef, useState } from 'react';
import type { Contract } from '../../hooks/useContracts';
import { contractAllowanceHours } from './contractLabels';
import { contractValidityDay } from './contractValidityDays';

function useContractIdentificationFields(c?: Contract) {
  const [name, setName] = useState(c?.name || '');
  const [organizationId, setOrganizationId] = useState(c?.organizationId || '');
  const [type, setType] = useState(c?.type || 'MONTHLY_HOURS');
  const [active, setActive] = useState(c?.active ?? true);
  const [approved, setApproved] = useState(c?.approved ?? false);
  const [serviceDeskIds, setServiceDeskIds] = useState<string[]>(
    c?.serviceDeskIds || c?.serviceDesks?.map((desk) => desk.id) || [],
  );
  return {
    name,
    setName,
    organizationId,
    setOrganizationId,
    type,
    setType,
    active,
    setActive,
    approved,
    setApproved,
    serviceDeskIds,
    setServiceDeskIds,
  };
}

function useContractValidityFields(c?: Contract) {
  const [startsAt, setStartsAt] = useState(contractValidityDay(c?.startsAt));
  const [endsAt, setEndsAt] = useState(contractValidityDay(c?.endsAt, true));
  const [adjustmentDate, setAdjustmentDate] = useState(
    c?.adjustmentDate?.slice(0, 10) || '',
  );
  return {
    startsAt,
    setStartsAt,
    endsAt,
    setEndsAt,
    adjustmentDate,
    setAdjustmentDate,
  };
}

function useContractConditionFields(c?: Contract) {
  const [scope, setScope] = useState(c?.scope || '');
  const [estimate, setEstimate] = useState(
    c?.estimatedMinutes == null ? '' : String(c.estimatedMinutes / 60),
  );
  // Dinheiro fica em centavos inteiros (null = não informado; 0 é um valor válido).
  const [price, setPrice] = useState<number | null>(c?.fixedPriceCents ?? null);
  const [hourly, setHourly] = useState<number | null>(
    c?.hourlyRateCents ?? null,
  );
  const [effectiveDay, setEffectiveDay] = useState('');
  const [hours, setHours] = useState(
    c ? String(contractAllowanceHours(c) ?? '') : '',
  );
  const [monthly, setMonthly] = useState<number | null>(
    c?.monthlyFeeCents ??
      // Contrato legado: só tem o valor mensal em reais, sem centavos gravados.
      (c?.monthlyValue == null ? null : Math.round(c.monthlyValue * 100)),
  );
  const [rate, setRate] = useState<number | null>(
    c?.excessHourlyRateCents ?? null,
  );
  return {
    scope,
    setScope,
    estimate,
    setEstimate,
    price,
    setPrice,
    hourly,
    setHourly,
    effectiveDay,
    setEffectiveDay,
    hours,
    setHours,
    monthly,
    setMonthly,
    rate,
    setRate,
  };
}

/** Estado dos campos do formulário de contrato e o aviso de alteração não salva. */
export function useContractFormFields(
  c: Contract | undefined,
  onDirtyChange?: (dirty: boolean) => void,
) {
  const fields = {
    ...useContractIdentificationFields(c),
    ...useContractValidityFields(c),
    ...useContractConditionFields(c),
  };
  const {
    name,
    organizationId,
    type,
    active,
    approved,
    serviceDeskIds,
    scope,
    estimate,
    price,
    hourly,
    effectiveDay,
    startsAt,
    endsAt,
    adjustmentDate,
    hours,
    monthly,
    rate,
  } = fields;
  // Sujo = algum campo difere do que o formulário tinha ao abrir (voltar ao valor original limpa). As mesas
  // entram ordenadas: marcar, desmarcar e marcar de novo muda a ordem, não o conjunto.
  const snapshot = JSON.stringify([
    name,
    organizationId,
    type,
    active,
    approved,
    [...serviceDeskIds].sort(),
    scope,
    estimate,
    price,
    hourly,
    effectiveDay,
    startsAt,
    endsAt,
    adjustmentDate,
    hours,
    monthly,
    rate,
  ]);
  const initialSnapshot = useRef(snapshot);
  const dirty = snapshot !== initialSnapshot.current;
  const dirtyCallback = useRef(onDirtyChange);
  dirtyCallback.current = onDirtyChange;
  useEffect(() => {
    dirtyCallback.current?.(dirty);
  }, [dirty]);
  return fields;
}

export type ContractFormFields = ReturnType<typeof useContractFormFields>;
