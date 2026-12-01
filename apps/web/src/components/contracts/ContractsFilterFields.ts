// Filtros e colunas da tela de contratos, fora da página porque o painel de filtros e a página os usam
// (issue 645, divisão da ContractsPage sem mudar comportamento).
import type { Contract } from '../../hooks/useContracts';
import type { EzDynamicFilterField } from '../ds/EzDynamicFilter';
import { contractApproval, modality } from './ContractViews';

// Mesmo padrão de filtro dinâmico por coluna usado em Clientes (OrganizationsPage).
export const CONTRACT_FILTER_FIELDS: EzDynamicFilterField[] = [
  {
    id: 'name',
    label: 'Contrato',
    getValue: (c: Contract) => c.name || 'Sem nome',
  },
  {
    id: 'organization',
    label: 'Empresa',
    getValue: (c: Contract) => c.organization?.name,
  },
  {
    id: 'modality',
    label: 'Modalidade',
    type: 'select',
    options: [
      { label: 'Empreito', value: 'Empreito' },
      {
        label: 'Horas Mensais + Excedente',
        value: 'Horas Mensais + Excedente',
      },
      { label: 'Horas Avulsas', value: 'Horas Avulsas' },
      { label: 'Cobertura', value: 'Cobertura' },
      { label: 'Pacote', value: 'Pacote' },
    ],
    getValue: (c: Contract) => modality(c),
  },
  {
    id: 'status',
    label: 'Status',
    type: 'select',
    options: [
      { label: 'Ativo', value: 'Ativo' },
      { label: 'Inativo', value: 'Inativo' },
    ],
    getValue: (c: Contract) => (c.active === false ? 'Inativo' : 'Ativo'),
  },
  {
    id: 'approved',
    label: 'Aprovação',
    type: 'select',
    options: [
      { label: 'Aprovado', value: 'Aprovado' },
      { label: 'Rascunho', value: 'Rascunho' },
      { label: 'Regularização pendente', value: 'Regularização pendente' },
    ],
    getValue: (c: Contract) => contractApproval(c),
  },
];

export const CONTRACT_SCREEN_CONFIG_BASE_COLUMNS = [
  { id: 'contract', label: 'Contrato' },
  { id: 'organization', label: 'Empresa' },
  { id: 'modality', label: 'Modalidade' },
  { id: 'situation', label: 'Situação' },
];

export const CONTRACT_SCREEN_CONFIG_FINANCIAL_COLUMNS = [
  { id: 'monthlyValue', label: 'Valor mensal' },
  { id: 'excessHourlyRate', label: 'Hora excedente' },
  { id: 'adjustmentDate', label: 'Reajuste' },
];
