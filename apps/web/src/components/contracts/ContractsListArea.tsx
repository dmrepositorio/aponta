import type { Dispatch, SetStateAction } from 'react';
import { Search } from 'lucide-react';
import type { Contract, useContracts } from '../../hooks/useContracts';
import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import { EzButton, EzTextInput } from '../ds';
import { ContractList } from './ContractViews';

// Modo grade da ContractsPage: busca rápida, contagem de filtros ativos e a grade. Só recebe props; a
// chave da grade (gridKey) e a seleção ficam na página, que remonta a grade para zerar a marcação
// (issue 645).
interface ContractsListAreaProps {
  filterSearch: string;
  setFilterSearch: Dispatch<SetStateAction<string>>;
  changeFilter: (apply: () => void) => void;
  activeFilterCount: number;
  clearFilters: () => void;
  gridKey: number;
  filteredContracts: Contract[];
  contracts: ReturnType<typeof useContracts>;
  showFinancial: boolean;
  openDetail: (id: string) => void;
  setSelectedContracts: Dispatch<SetStateAction<Contract[]>>;
  screenConfig: ReturnType<typeof useUserScreenConfig>['config'];
}

export function ContractsListArea({
  filterSearch,
  setFilterSearch,
  changeFilter,
  activeFilterCount,
  clearFilters,
  gridKey,
  filteredContracts,
  contracts,
  showFinancial,
  openDetail,
  setSelectedContracts,
  screenConfig,
}: ContractsListAreaProps) {
  return (
    <div className="isolate flex-1 p-3 overflow-x-auto min-w-0 flex flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="w-full sm:max-w-sm">
          <EzTextInput
            aria-label="Buscar contrato ou empresa"
            placeholder="Buscar contrato ou empresa…"
            size="slim"
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            value={filterSearch}
            onChange={(e) =>
              changeFilter(() => setFilterSearch(e.target.value))
            }
          />
        </div>
        {activeFilterCount > 0 && (
          <div className="flex items-center gap-2">
            <span
              aria-live="polite"
              className="text-sm font-medium text-gray-700"
            >
              {activeFilterCount === 1
                ? '1 filtro ativo'
                : `${activeFilterCount} filtros ativos`}
            </span>
            <EzButton
              variant="tertiary"
              size="small"
              label="Limpar filtros"
              onClick={clearFilters}
            />
          </div>
        )}
      </div>
      <ContractList
        key={gridKey}
        contracts={filteredContracts}
        loading={contracts.isLoading}
        error={contracts.isError}
        showFinancial={showFinancial}
        onDetail={openDetail}
        selectable
        onSelectionChange={setSelectedContracts}
        density={screenConfig.grid.density}
        initialColumnVisibility={screenConfig.grid.columnVisibility}
      />
    </div>
  );
}
