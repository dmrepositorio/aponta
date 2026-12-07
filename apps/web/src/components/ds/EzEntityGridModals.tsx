// Menu do canto, modal de estatísticas e configurador de colunas da grade (issue 678).
import type { RefObject } from 'react';
import type { Table } from '@tanstack/react-table';
import { EzGridColumnConfigModal } from './EzGridColumnConfigModal';
import { EzGridCornerMenuPopover } from './EzGridCornerMenuPopover';
import {
  EzGridStatisticsModal,
  type NumericStatistic,
} from './EzGridStatisticsModal';
import type { EzGridLocalState } from './useEzGridLocalState';

export function EzEntityGridModals<T>({
  isCornerMenuOpen,
  setIsCornerMenuOpen,
  cornerMenuButtonRef,
  currentDensity,
  setCurrentDensity,
  table,
  setIsColumnConfigModalOpen,
  setIsStatisticsModalOpen,
  handleScrollToColumn,
  isStatisticsModalOpen,
  numericStatistics,
  isColumnConfigModalOpen,
}: Pick<
  EzGridLocalState,
  | 'isCornerMenuOpen'
  | 'setIsCornerMenuOpen'
  | 'currentDensity'
  | 'setCurrentDensity'
  | 'setIsColumnConfigModalOpen'
  | 'setIsStatisticsModalOpen'
  | 'isStatisticsModalOpen'
  | 'isColumnConfigModalOpen'
> & {
  cornerMenuButtonRef: RefObject<HTMLButtonElement | null>;
  table: Table<T>;
  handleScrollToColumn: (colId: string) => void;
  numericStatistics: NumericStatistic[];
}) {
  return (
    <>
      {/* Corner Menu Popover */}
      {isCornerMenuOpen && (
        <EzGridCornerMenuPopover
          triggerElement={cornerMenuButtonRef.current}
          density={currentDensity}
          onToggleDensity={() =>
            setCurrentDensity((prev) =>
              prev === 'compact' ? 'comfortable' : 'compact',
            )
          }
          onClearAllFilters={() => table.resetColumnFilters()}
          onOpenColumnConfig={() => setIsColumnConfigModalOpen(true)}
          onOpenStatistics={() => setIsStatisticsModalOpen(true)}
          columnsList={table
            .getAllLeafColumns()
            .filter((c) => c.id !== 'select' && c.id !== '__rowNumber__')
            .map((c) => ({
              id: c.id,
              label:
                typeof c.columnDef.header === 'string'
                  ? c.columnDef.header
                  : c.id,
            }))}
          onSelectColumn={handleScrollToColumn}
          onClose={() => setIsCornerMenuOpen(false)}
        />
      )}

      {/* Statistics Modal */}
      {isStatisticsModalOpen && (
        <EzGridStatisticsModal
          statistics={numericStatistics}
          onClose={() => setIsStatisticsModalOpen(false)}
        />
      )}

      {/* Column Config Modal */}
      {isColumnConfigModalOpen && (
        <EzGridColumnConfigModal
          columns={table
            .getAllLeafColumns()
            .filter((c) => c.id !== 'select' && c.id !== '__rowNumber__')
            .map((c) => ({
              id: c.id,
              label:
                typeof c.columnDef.header === 'string'
                  ? c.columnDef.header
                  : c.id,
              isVisible: c.getIsVisible(),
            }))}
          onToggleColumn={(colId) => {
            const col = table.getColumn(colId);
            if (col) col.toggleVisibility();
          }}
          onRestoreDefaults={() => table.resetColumnVisibility()}
          onClose={() => setIsColumnConfigModalOpen(false)}
        />
      )}
    </>
  );
}
