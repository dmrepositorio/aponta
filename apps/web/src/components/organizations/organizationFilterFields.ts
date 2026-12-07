import type { EzDynamicFilterField } from '../ds/EzDynamicFilter';
import type { Organization } from './organizationsPageTypes';

// Campos filtráveis dinamicamente (um por coluna da grade) - padrão Sankhya.
export const ORG_FILTER_FIELDS: EzDynamicFilterField[] = [
  { id: 'name', label: 'Nome', getValue: (o: Organization) => o.name },
  {
    id: 'legalName',
    label: 'Razão Social',
    getValue: (o: Organization) => o.legalName,
  },
  {
    id: 'document',
    label: 'CPF / CNPJ',
    getValue: (o: Organization) => (o.documentType === 'CPF' ? o.cpf : o.cnpj),
  },
  {
    id: 'status',
    label: 'Status',
    type: 'select',
    options: [
      { label: 'Ativo', value: 'Ativo' },
      { label: 'Inativo', value: 'Inativo' },
    ],
    getValue: (o: Organization) => (o.active === false ? 'Inativo' : 'Ativo'),
  },
  {
    id: 'clientes',
    label: 'Usuários',
    type: 'number',
    getValue: (o: Organization) => o._count?.users ?? 0,
  },
  {
    id: 'stateRegistration',
    label: 'Inscrição Estadual',
    getValue: (o: Organization) => o.stateRegistration,
  },
  {
    id: 'municipalRegistration',
    label: 'Inscrição Municipal',
    getValue: (o: Organization) => o.municipalRegistration,
  },
  {
    id: 'workFolder',
    label: 'Pasta de Trabalho',
    getValue: (o: Organization) => o.workFolder,
  },
  {
    id: 'serviceType',
    label: 'Perfil',
    getValue: (o: Organization) => o.serviceType,
  },
  {
    id: 'healthStatus',
    label: 'Saúde',
    getValue: (o: Organization) => o.healthStatus,
  },
];
