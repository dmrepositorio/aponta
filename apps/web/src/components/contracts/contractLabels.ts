import type { Contract } from '../../hooks/useContracts';
import { approvalLabel } from './ContractStateTags';

export const contractMoney = (value: number | null | undefined) =>
  value == null
    ? 'Não informado'
    : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const contractDateLabel = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
    : 'Não informada';
// Horas em pt-BR: vírgula decimal e no máximo duas casas (80 min = 1,33h). Só exibição; o valor salvo é em minutos.
export const hoursLabel = (hours: number) =>
  `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}h`;
export const contractAllowanceHours = (c: Contract) =>
  c.includedMinutes != null ? c.includedMinutes / 60 : c.hoursLimit;
export const commercialModalities: Record<string, string> = {
  FIXED_PROJECT: 'Empreito',
  MONTHLY_HOURS: 'Horas Mensais + Excedente',
  HOURLY: 'Horas Avulsas',
};
export const modality = (c: Contract) =>
  commercialModalities[c.type] ||
  (c.type === 'HOURS_LIMIT'
    ? `Pacote: ${contractAllowanceHours(c) == null ? '—h' : hoursLabel(contractAllowanceHours(c) as number)}`
    : 'Cobertura');
export const isLegacyContract = (c: Contract) => !commercialModalities[c.type];
export const contractApproval = (c: Contract) =>
  approvalLabel({ legacy: isLegacyContract(c), approved: !!c.approved });
