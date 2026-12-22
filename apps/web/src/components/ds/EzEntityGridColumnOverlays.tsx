// Filtro e menu da coluna aberta na grade (issue 678).
import type { RefObject } from 'react';
import type { Table } from '@tanstack/react-table';
import { EzColumnFilterPopover } from './EzColumnFilterPopover';
import { EzColumnMenuPopover } from './EzColumnMenuPopover';
import type { EzGridLocalState } from './useEzGridLocalState';

export function EzEntityGridColumnOverlays<T>({
  activeFilterColumnId,
  setActiveFilterColumnId,
  activeMenuColumnId,
  setActiveMenuColumnId,
  table,
  filterButtonRefs,
  columnMenuButtonRefs,
  getColumnUniqueValues,
  localGroupBy,
  handleToggleColumnPin,
  enableColumnGrouping,
  handleToggleColumnGroup,
  setIsColumnConfigModalOpen,
}: Pick<
  EzGridLocalState,
  | 'activeFilterColumnId'
  | 'setActiveFilterColumnId'
  | 'activeMenuColumnId'
  | 'setActiveMenuColumnId'
  | 'localGroupBy'
  | 'setIsColumnConfigModalOpen'
> & {
  table: Table<T>;
  filterButtonRefs: RefObject<Map<string, HTMLButtonElement>>;
  columnMenuButtonRefs: RefObject<Map<string, HTMLButtonElement>>;
  getColumnUniqueValues: (
    columnId: string,
  ) => { value: string; count: number }[];
  handleToggleColumnPin: (colId: string) => void;
  enableColumnGrouping: boolean;
  handleToggleColumnGroup: (colId: string) => void;
}) {
  return (
    <>
      {/* Column Filter Popover */}
      {activeFilterColumnId &&
        (() => {
          const activeCol = table.getColumn(activeFilterColumnId);
          if (!activeCol) return null;
          const columnHeader = activeCol.columnDef.header;
          const label =
            typeof columnHeader === 'string'
              ? columnHeader
              : (activeCol.columnDef.id ?? activeCol.id);
          const triggerEl = filterButtonRefs.current.get(activeFilterColumnId);

          return (
            <EzColumnFilterPopover
              triggerElement={triggerEl}
              columnTitle={label}
              uniqueValues={getColumnUniqueValues(activeFilterColumnId)}
              currentFilter={activeCol.getFilterValue() as string[] | undefined}
              onApply={(selectedValues) => {
                activeCol.setFilterValue(selectedValues);
                setActiveFilterColumnId(null);
              }}
              onClose={() => setActiveFilterColumnId(null)}
            />
          );
        })()}

      {/* Column Menu Popover */}
      {activeMenuColumnId &&
        (() => {
          const col = table.getColumn(activeMenuColumnId);
          if (!col) return null;
          const header = col.columnDef.header;
          const title =
            col.id === '__rowNumber__'
              ? 'Número da linha'
              : typeof header === 'string'
                ? header
                : (col.columnDef.id ?? col.id);
          const triggerEl =
            columnMenuButtonRefs.current.get(activeMenuColumnId);

          return (
            <EzColumnMenuPopover
              triggerElement={triggerEl}
              columnTitle={title}
              canSort={col.getCanSort()}
              sortDirection={col.getIsSorted()}
              canFilter={col.getCanFilter()}
              isPinned={col.getIsPinned()}
              isGrouped={localGroupBy.includes(col.id)}
              onSortAsc={() => col.toggleSorting(false)}
              onSortDesc={() => col.toggleSorting(true)}
              onOpenFilter={() => setActiveFilterColumnId(activeMenuColumnId)}
              onTogglePin={() => handleToggleColumnPin(col.id)}
              onToggleGroup={
                enableColumnGrouping
                  ? () => handleToggleColumnGroup(col.id)
                  : undefined
              }
              onHideColumn={() => col.toggleVisibility(false)}
              onOpenColumnConfig={() => setIsColumnConfigModalOpen(true)}
              onClose={() => setActiveMenuColumnId(null)}
            />
          );
        })()}
    </>
  );
}
