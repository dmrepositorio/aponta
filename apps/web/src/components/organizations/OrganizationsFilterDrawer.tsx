import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import {
  EzComboBox,
  EzDynamicFilter,
  EzFilterDrawer,
  EzTextInput,
} from '../ds';
import type { EzDynamicFilterRule } from '../ds/EzDynamicFilter';
import { ORG_FILTER_FIELDS } from './organizationFilterFields';

interface OrganizationsFilterDrawerProps {
  isFilterPanelOpen: boolean;
  setIsFilterPanelOpen: (isOpen: boolean) => void;
  clearFilters: () => void;
  screenConfig: ReturnType<typeof useUserScreenConfig>['config'];
  saveFilter: ReturnType<typeof useUserScreenConfig>['saveFilter'];
  deleteFilter: ReturnType<typeof useUserScreenConfig>['deleteFilter'];
  activeSavedFilterId: string | null;
  setActiveSavedFilterId: (filterId: string | null) => void;
  filterSearch: string;
  setFilterSearch: (search: string) => void;
  filterStatus: 'ALL' | 'ACTIVE' | 'INACTIVE';
  setFilterStatus: (status: 'ALL' | 'ACTIVE' | 'INACTIVE') => void;
  filterDocType: 'ALL' | 'CNPJ' | 'CPF';
  setFilterDocType: (docType: 'ALL' | 'CNPJ' | 'CPF') => void;
  dynamicRules: EzDynamicFilterRule[];
  setDynamicRules: (rules: EzDynamicFilterRule[]) => void;
}

export function OrganizationsFilterDrawer({
  isFilterPanelOpen,
  setIsFilterPanelOpen,
  clearFilters,
  screenConfig,
  saveFilter,
  deleteFilter,
  activeSavedFilterId,
  setActiveSavedFilterId,
  filterSearch,
  setFilterSearch,
  filterStatus,
  setFilterStatus,
  filterDocType,
  setFilterDocType,
  dynamicRules,
  setDynamicRules,
}: OrganizationsFilterDrawerProps) {
  return (
    <EzFilterDrawer
      isOpen={isFilterPanelOpen}
      onClose={() => setIsFilterPanelOpen(false)}
      onClear={clearFilters}
      title="Filtros de Clientes"
      savedFilters={screenConfig.savedFilters}
      activeSavedFilterId={activeSavedFilterId}
      onApplySavedFilter={(sf) => {
        setActiveSavedFilterId(sf.id);
        if (sf.criteria.search !== undefined)
          setFilterSearch(sf.criteria.search);
        if (sf.criteria.status !== undefined)
          setFilterStatus(sf.criteria.status);
        if (sf.criteria.docType !== undefined)
          setFilterDocType(sf.criteria.docType);
        setDynamicRules(
          Array.isArray(sf.criteria.rules) ? sf.criteria.rules : [],
        );
      }}
      onSaveCurrentFilter={(name) => {
        saveFilter(name, {
          search: filterSearch,
          status: filterStatus,
          docType: filterDocType,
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
            Buscar Parceiro
          </label>
          <EzTextInput
            id="filter-search-input"
            placeholder="Nome, Razão Social, CNPJ…"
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
            onChange={(e) => setFilterStatus(e.target.value as any)}
          >
            <option value="ALL">Todos os status</option>
            <option value="ACTIVE">Apenas Ativos</option>
            <option value="INACTIVE">Apenas Inativos</option>
          </EzComboBox>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="filter-doctype-select"
            className="text-xs font-medium text-gray-700"
          >
            Tipo de Documento
          </label>
          <EzComboBox
            id="filter-doctype-select"
            value={filterDocType}
            onChange={(e) => setFilterDocType(e.target.value as any)}
          >
            <option value="ALL">Todos os documentos</option>
            <option value="CNPJ">Pessoa Jurídica (CNPJ)</option>
            <option value="CPF">Pessoa Física (CPF)</option>
          </EzComboBox>
        </div>

        <EzDynamicFilter
          fields={ORG_FILTER_FIELDS}
          rules={dynamicRules}
          onChange={setDynamicRules}
        />
      </div>
    </EzFilterDrawer>
  );
}
