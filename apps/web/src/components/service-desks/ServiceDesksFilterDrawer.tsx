// Painel lateral de Filtros (Sankhya parity), mesmo padrão de OrganizationsPage.tsx (issue 666).
import type { Dispatch, SetStateAction } from 'react';
import {
  EzComboBox,
  EzDynamicFilter,
  EzFilterDrawer,
  EzTextInput,
} from '../ds';
import type { EzDynamicFilterRule } from '../ds/EzDynamicFilter';
import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import {
  SERVICE_DESK_FILTER_FIELDS,
  type ServiceDeskStatusFilter,
} from './serviceDesksPageCommon';

type ScreenConfigState = ReturnType<typeof useUserScreenConfig>;

export function ServiceDesksFilterDrawer({
  isFilterPanelOpen,
  setIsFilterPanelOpen,
  clearFilters,
  screenConfig,
  activeSavedFilterId,
  setActiveSavedFilterId,
  filterSearch,
  setFilterSearch,
  filterStatus,
  setFilterStatus,
  dynamicRules,
  setDynamicRules,
  saveFilter,
  deleteFilter,
}: {
  isFilterPanelOpen: boolean;
  setIsFilterPanelOpen: Dispatch<SetStateAction<boolean>>;
  clearFilters: () => void;
  screenConfig: ScreenConfigState['config'];
  activeSavedFilterId: string | null;
  setActiveSavedFilterId: Dispatch<SetStateAction<string | null>>;
  filterSearch: string;
  setFilterSearch: Dispatch<SetStateAction<string>>;
  filterStatus: ServiceDeskStatusFilter;
  setFilterStatus: Dispatch<SetStateAction<ServiceDeskStatusFilter>>;
  dynamicRules: EzDynamicFilterRule[];
  setDynamicRules: Dispatch<SetStateAction<EzDynamicFilterRule[]>>;
  saveFilter: ScreenConfigState['saveFilter'];
  deleteFilter: ScreenConfigState['deleteFilter'];
}) {
  return (
    <EzFilterDrawer
      isOpen={isFilterPanelOpen}
      onClose={() => setIsFilterPanelOpen(false)}
      onClear={clearFilters}
      title="Filtros de Mesas"
      savedFilters={screenConfig.savedFilters}
      activeSavedFilterId={activeSavedFilterId}
      onApplySavedFilter={(sf) => {
        setActiveSavedFilterId(sf.id);
        if (sf.criteria.search !== undefined)
          setFilterSearch(sf.criteria.search);
        if (sf.criteria.status !== undefined)
          setFilterStatus(sf.criteria.status);
        setDynamicRules(
          Array.isArray(sf.criteria.rules) ? sf.criteria.rules : [],
        );
      }}
      onSaveCurrentFilter={(name) => {
        saveFilter(name, {
          search: filterSearch,
          status: filterStatus,
          rules: dynamicRules,
        });
      }}
      onDeleteSavedFilter={(id) => {
        deleteFilter(id);
        if (activeSavedFilterId === id) setActiveSavedFilterId(null);
      }}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="filter-search-input"
            className="text-xs font-medium text-gray-700"
          >
            Buscar Mesa
          </label>
          <EzTextInput
            id="filter-search-input"
            placeholder="Nome, Nome de exibição…"
            value={filterSearch}
            onChange={(e) => setFilterSearch(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="filter-status-select"
            className="text-xs font-medium text-gray-700"
          >
            Status
          </label>
          <EzComboBox
            id="filter-status-select"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as ServiceDeskStatusFilter)
            }
          >
            <option value="ALL">Todos os status</option>
            <option value="ACTIVE">Ativa</option>
            <option value="INACTIVE">Inativa</option>
          </EzComboBox>
        </div>

        <EzDynamicFilter
          fields={SERVICE_DESK_FILTER_FIELDS}
          rules={dynamicRules}
          onChange={setDynamicRules}
        />
      </div>
    </EzFilterDrawer>
  );
}
