import { Dispatch, SetStateAction } from 'react';
import { EzCheck, EzComboBox, EzDynamicFilter, EzFilterDrawer } from '../ds';
import { ROLE_LABELS } from './UserForm';
import {
  FILTER_FIELDS,
  Filters,
  NO_FILTERS,
  StatusFilter,
} from './usersPageCommon';
import type { PermissionGroupListItem } from '../../hooks/usePermissionGroups';
import type { TechnicalGroupListItem } from '../../hooks/useTechnicalGroups';
import type { UserScreenConfig } from '../../hooks/useUserScreenConfig';

// Painel de filtros da lista de usuários. Os filtros, a página e o filtro salvo ativo ficam na
// página, porque a consulta, a chave da grade e o contador de registros dependem deles
// (issue 653, divisão da UsersPage sem mudar comportamento).

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Todos os status' },
  { value: 'ACTIVE', label: 'Ativo' },
  { value: 'INACTIVE', label: 'Inativo' },
  { value: 'PENDING', label: 'Convite pendente' },
];

const label = (htmlFor: string, text: string) => (
  <label htmlFor={htmlFor} className="text-xs font-medium text-gray-700">
    {text}
  </label>
);

interface UsersPageFilterDrawerProps {
  isFilterOpen: boolean;
  setIsFilterOpen: Dispatch<SetStateAction<boolean>>;
  change: (patch: Partial<Filters>) => void;
  config: UserScreenConfig;
  activeSavedFilterId: string | null;
  setActiveSavedFilterId: Dispatch<SetStateAction<string | null>>;
  setFilters: Dispatch<SetStateAction<Filters>>;
  setPage: Dispatch<SetStateAction<number>>;
  saveFilter: (name: string, criteria: Filters) => unknown;
  deleteFilter: (id: string) => unknown;
  filters: Filters;
  toggleRole: (role: string) => void;
  technicalGroups: TechnicalGroupListItem[] | undefined;
  permissionGroups: PermissionGroupListItem[] | undefined;
}

export function UsersPageFilterDrawer({
  isFilterOpen,
  setIsFilterOpen,
  change,
  config,
  activeSavedFilterId,
  setActiveSavedFilterId,
  setFilters,
  setPage,
  saveFilter,
  deleteFilter,
  filters,
  toggleRole,
  technicalGroups,
  permissionGroups,
}: UsersPageFilterDrawerProps) {
  return (
    <EzFilterDrawer
      isOpen={isFilterOpen}
      onClose={() => setIsFilterOpen(false)}
      onClear={() => {
        change(NO_FILTERS);
      }}
      title="Filtros de Usuários"
      savedFilters={config.savedFilters}
      activeSavedFilterId={activeSavedFilterId}
      onApplySavedFilter={(saved) => {
        setFilters({ ...NO_FILTERS, ...saved.criteria });
        setPage(1);
        setActiveSavedFilterId(saved.id);
      }}
      onSaveCurrentFilter={(name) => saveFilter(name, filters)}
      onDeleteSavedFilter={(id) => {
        deleteFilter(id);
        if (activeSavedFilterId === id) setActiveSavedFilterId(null);
      }}
    >
      <div className="space-y-4">
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-xs font-medium text-gray-700">
            Tipo
          </legend>
          {Object.entries(ROLE_LABELS).map(([role, text]) => (
            <div key={role}>
              <EzCheck
                id={`filter-role-${role}`}
                label={text}
                checked={filters.roles.includes(role)}
                onChange={() => toggleRole(role)}
              />
            </div>
          ))}
        </fieldset>

        <div className="space-y-1.5">
          {label('filter-status-select', 'Status')}
          <EzComboBox
            id="filter-status-select"
            value={filters.status}
            onChange={(e) => change({ status: e.target.value as StatusFilter })}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </EzComboBox>
        </div>

        <div className="space-y-1.5">
          {label('filter-technical-group', 'Grupo de atendentes')}
          <EzComboBox
            id="filter-technical-group"
            value={filters.technicalGroupId}
            onChange={(e) => change({ technicalGroupId: e.target.value })}
          >
            <option value="">Todos os grupos</option>
            {(technicalGroups ?? []).map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </EzComboBox>
        </div>

        <div className="space-y-1.5">
          {label('filter-permission-group', 'Grupo de permissões')}
          <EzComboBox
            id="filter-permission-group"
            value={filters.permissionGroupId}
            onChange={(e) => change({ permissionGroupId: e.target.value })}
          >
            <option value="">Todos os grupos</option>
            {(permissionGroups ?? []).map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </EzComboBox>
        </div>

        {/* shortcut: filtros dinâmicos valem só para a página carregada; os de cima vão ao servidor. */}
        <EzDynamicFilter
          fields={FILTER_FIELDS}
          rules={filters.rules}
          onChange={(rules) => change({ rules })}
        />
      </div>
    </EzFilterDrawer>
  );
}
