import type { ColumnDef } from '@tanstack/react-table';
import type { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import { EzButton, EzEmptyCard, EzEntityGrid } from '../ds';
import { InlineCellContext } from './OrgInlineEdit';
import type { InlineCellState } from './OrgInlineEdit';
import type { Organization } from './organizationsPageTypes';

interface OrganizationsGridAreaProps {
  orgs: Organization[] | undefined;
  filteredOrgs: Organization[];
  filtersHideAllOrgs: boolean;
  clearFilters: () => void;
  inlineCells: InlineCellState;
  gridKey: number;
  orgColumns: ColumnDef<Organization>[];
  screenConfig: ReturnType<typeof useUserScreenConfig>['config'];
  setColumnOrder: ReturnType<typeof useUserScreenConfig>['setColumnOrder'];
  setSelectedOrgs: (selected: Organization[]) => void;
  setFocusedIndex: (index: number) => void;
}

export function OrganizationsGridArea({
  orgs,
  filteredOrgs,
  filtersHideAllOrgs,
  clearFilters,
  inlineCells,
  gridKey,
  orgColumns,
  screenConfig,
  setColumnOrder,
  setSelectedOrgs,
  setFocusedIndex,
}: OrganizationsGridAreaProps) {
  return (
    <div
      data-testid="organizations-grid-content"
      className="isolate flex-1 p-3 overflow-x-auto touch-pan-x touch-pan-y overscroll-x-contain min-w-0 flex flex-col"
    >
      {orgs?.length === 0 ? (
        <div className="p-4">
          <EzEmptyCard title="Nenhuma empresa cadastrada ainda." />
        </div>
      ) : filtersHideAllOrgs ? (
        // ORG-06 (#470): os filtros zeraram a lista; a grade desmonta e a seleção é descartada pelo efeito da página.
        <div className="p-4">
          <EzEmptyCard
            title="Nenhum cliente encontrado"
            description="Nenhum cliente corresponde aos filtros aplicados."
            action={
              <EzButton
                variant="secondary"
                size="small"
                label="Limpar filtros"
                onClick={clearFilters}
              />
            }
          />
        </div>
      ) : (
        <InlineCellContext.Provider value={inlineCells}>
          <EzEntityGrid
            tableLabel="Organizações"
            key={gridKey}
            columns={orgColumns}
            data={filteredOrgs}
            getRowId={(org) => org.id}
            showRowNumbers
            compactBelowSm
            enableColumnGrouping={false}
            selectable
            showGridCornerMenu
            enableColumnMenu
            enableColumnFilters
            zebraStriping
            density={screenConfig.grid.density}
            initialColumnVisibility={screenConfig.grid.columnVisibility}
            showStatusBar={false}
            enableColumnReorder
            columnOrder={screenConfig.grid.columnOrder}
            onColumnOrderChange={setColumnOrder}
            pageSize={10}
            onSelectionChange={(selected) => {
              setSelectedOrgs(selected);
              if (selected.length > 0) {
                const idx = filteredOrgs.findIndex(
                  (o) => o.id === selected[0].id,
                );
                if (idx !== -1) setFocusedIndex(idx);
              }
            }}
          />
        </InlineCellContext.Provider>
      )}
    </div>
  );
}
