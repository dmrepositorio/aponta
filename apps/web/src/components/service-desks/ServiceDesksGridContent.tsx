// Área da grade: erro de carga, vazio (sem mesas ou sem resultado do filtro) ou a grade (issue 666).
import type { Dispatch, SetStateAction } from 'react';
import { EzButton, EzEmptyCard } from '../ds';
import { EzEntityGrid } from '../ds/EzEntityGrid';
// O EzEmptyCard do barrel (EzCardItem) não tem variant de erro; o standalone tem (ícone vermelho).
import { EzEmptyCard as EzErrorCard } from '../ds/EzEmptyCard';
import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import type { ServiceDesk } from './serviceDesksPageCommon';
import type { serviceDeskColumns } from './ServiceDesksPageColumns';

export function ServiceDesksGridContent({
  isLoadError,
  serviceDesks,
  isFetching,
  refetch,
  filteredDesks,
  totalCount,
  guard,
  handleInsert,
  clearFilters,
  serviceDeskGridColumns,
  screenConfig,
  setSelectedDesks,
  setPageInfo,
}: {
  isLoadError: boolean;
  serviceDesks: ServiceDesk[] | undefined;
  isFetching: boolean;
  refetch: () => unknown;
  filteredDesks: ServiceDesk[];
  totalCount: number;
  guard: (action: () => void) => void;
  handleInsert: () => void;
  clearFilters: () => void;
  serviceDeskGridColumns: ReturnType<typeof serviceDeskColumns>;
  screenConfig: ReturnType<typeof useUserScreenConfig>['config'];
  setSelectedDesks: Dispatch<SetStateAction<ServiceDesk[]>>;
  setPageInfo: Dispatch<
    SetStateAction<{ inicio: number; fim: number; total: number }>
  >;
}) {
  return (
    <div
      data-testid="service-desks-grid-content"
      className="isolate flex-1 p-3 overflow-x-auto touch-pan-x touch-pan-y overscroll-x-contain min-w-0 flex flex-col"
    >
      {isLoadError && !serviceDesks ? (
        <div className="p-4">
          <EzErrorCard
            variant="error"
            title="Não foi possível carregar as mesas."
            description="Verifique a conexão e tente de novo."
            action={
              <EzButton
                variant="secondary"
                size="small"
                loading={isFetching}
                onClick={() => void refetch()}
              >
                Tentar de novo
              </EzButton>
            }
          />
        </div>
      ) : filteredDesks.length === 0 ? (
        <div className="p-4">
          {totalCount === 0 ? (
            <EzEmptyCard
              title="Nenhuma mesa cadastrada ainda."
              action={
                <EzButton onClick={() => guard(handleInsert)}>
                  Nova mesa
                </EzButton>
              }
            />
          ) : (
            <EzEmptyCard
              title="Nenhuma mesa encontrada"
              description="Nenhuma mesa combina com os filtros aplicados."
              action={
                <EzButton variant="secondary" onClick={clearFilters}>
                  Limpar filtros
                </EzButton>
              }
            />
          )}
        </div>
      ) : (
        <EzEntityGrid
          tableLabel="Mesas de serviço"
          data={filteredDesks}
          columns={serviceDeskGridColumns}
          selectable
          showRowNumbers
          enableColumnMenu
          enableColumnFilters
          zebraStriping
          density={screenConfig.grid.density}
          initialColumnVisibility={screenConfig.grid.columnVisibility}
          onSelectionChange={setSelectedDesks}
          onPaginationInfoChange={setPageInfo}
          pageSize={10}
        />
      )}
    </div>
  );
}
