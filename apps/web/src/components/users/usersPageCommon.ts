import type {
  EzDynamicFilterField,
  EzDynamicFilterRule,
} from '../ds/EzDynamicFilter';
import { UserListItem, UsersListParams } from '../../hooks/useUsers';

// Tipos e constantes do filtro de usuários, usados pela página, pelo painel de filtros e pela grade.
// Ficam num arquivo sem componente para que as partes não importem da página que as importa
// (issue 653, divisão da UsersPage sem mudar comportamento).

export type StatusFilter = 'ALL' | NonNullable<UsersListParams['status']>;

/** Estado do painel de filtros: tudo menos `rules` vai ao servidor; `rules` filtra só a página carregada. */
export interface Filters {
  search: string;
  roles: string[];
  status: StatusFilter;
  technicalGroupId: string;
  permissionGroupId: string;
  rules: EzDynamicFilterRule[];
}

export const NO_FILTERS: Filters = {
  search: '',
  roles: [],
  status: 'ALL',
  technicalGroupId: '',
  permissionGroupId: '',
  rules: [],
};

export const FILTER_FIELDS: EzDynamicFilterField[] = [
  { id: 'name', label: 'Nome', getValue: (u: UserListItem) => u.name },
  { id: 'email', label: 'E-mail', getValue: (u: UserListItem) => u.email },
  {
    id: 'technicalGroup',
    label: 'Grupo de atendentes',
    getValue: (u: UserListItem) => u.technicalGroup?.name,
  },
];
