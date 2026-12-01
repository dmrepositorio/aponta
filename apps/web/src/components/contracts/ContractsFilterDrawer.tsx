import type { Dispatch, SetStateAction } from 'react';
import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import {
  EzComboBox,
  EzDynamicFilter,
  EzFilterDrawer,
  EzTextInput,
} from '../ds';
import type { EzDynamicFilterRule } from '../ds/EzDynamicFilter';
import { CONTRACT_FILTER_FIELDS } from './ContractsFilterFields';

type ContractsScreenConfigHook = ReturnType<typeof useUserScreenConfig>;

// Painel lateral de filtros da ContractsPage. O estado dos filtros fica na página porque a grade, a busca
// rápida e a contagem de filtros ativos o leem, e porque toda troca de filtro limpa a seleção (changeFilter)
// (issue 645).
interface ContractsFilterDrawerProps {
  isFilterPanelOpen: boolean;
  setIsFilterPanelOpen: Dispatch<SetStateAction<boolean>>;
  clearFilters: () => void;
  screenConfig: ContractsScreenConfigHook['config'];
  saveFilter: ContractsScreenConfigHook['saveFilter'];
  deleteFilter: ContractsScreenConfigHook['deleteFilter'];
  activeSavedFilterId: string | null;
  setActiveSavedFilterId: Dispatch<SetStateAction<string | null>>;
  changeFilter: (apply: () => void) => void;
  filterSearch: string;
  setFilterSearch: Dispatch<SetStateAction<string>>;
  filterStatus: 'ALL' | 'ACTIVE' | 'INACTIVE';
  setFilterStatus: Dispatch<SetStateAction<'ALL' | 'ACTIVE' | 'INACTIVE'>>;
  dynamicRules: EzDynamicFilterRule[];
  setDynamicRules: Dispatch<SetStateAction<EzDynamicFilterRule[]>>;
}

export function ContractsFilterDrawer({
  isFilterPanelOpen,
  setIsFilterPanelOpen,
  clearFilters,
  screenConfig,
  saveFilter,
  deleteFilter,
  activeSavedFilterId,
  setActiveSavedFilterId,
  changeFilter,
  filterSearch,
  setFilterSearch,
  filterStatus,
  setFilterStatus,
  dynamicRules,
  setDynamicRules,
}: ContractsFilterDrawerProps) {
  return (
    <EzFilterDrawer
      isOpen={isFilterPanelOpen}
      onClose={() => setIsFilterPanelOpen(false)}
      onClear={clearFilters}
      title="Filtros de Contratos"
      savedFilters={screenConfig.savedFilters}
      activeSavedFilterId={activeSavedFilterId}
      onApplySavedFilter={(sf) =>
        changeFilter(() => {
          setActiveSavedFilterId(sf.id);
          if (sf.criteria.search !== undefined)
            setFilterSearch(sf.criteria.search);
          if (sf.criteria.status !== undefined)
            setFilterStatus(sf.criteria.status);
          setDynamicRules(
            Array.isArray(sf.criteria.rules) ? sf.criteria.rules : [],
          );
        })
      }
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
            htmlFor="contract-filter-search-input"
            className="text-xs font-medium text-gray-700"
          >
            Buscar Contrato/Empresa
          </label>
          <EzTextInput
            id="contract-filter-search-input"
            placeholder="Nome do contrato ou empresa…"
            value={filterSearch}
            onChange={(e) =>
              changeFilter(() => setFilterSearch(e.target.value))
            }
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="contract-filter-status-select"
            className="text-xs font-medium text-gray-700"
          >
            Status
          </label>
          <EzComboBox
            id="contract-filter-status-select"
            value={filterStatus}
            onChange={(e) =>
              changeFilter(() =>
                setFilterStatus(
                  e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE',
                ),
              )
            }
          >
            <option value="ALL">Todos os status</option>
            <option value="ACTIVE">Apenas Ativos</option>
            <option value="INACTIVE">Apenas Inativos</option>
          </EzComboBox>
        </div>

        <EzDynamicFilter
          fields={CONTRACT_FILTER_FIELDS}
          rules={dynamicRules}
          onChange={(rules) => changeFilter(() => setDynamicRules(rules))}
        />
      </div>
    </EzFilterDrawer>
  );
}
