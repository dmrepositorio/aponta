// Barra de filtros e barra de tarefas acima da grade (issue 678).
import { EzFilterBar } from './EzFilterBar';
import { EzTaskbar } from './EzTaskbar';
import type { EzEntityGridProps } from './ezEntityGridTypes';
import type { EzGridLocalState } from './useEzGridLocalState';

export function EzEntityGridToolbar({
  showFilterBar,
  filters,
  onFilterChange,
  onApplyAll,
  showTaskbar,
  taskbarButtons,
  setIsColumnConfigModalOpen,
  onTaskbarAction,
}: Pick<
  EzEntityGridProps<unknown>,
  | 'filters'
  | 'onFilterChange'
  | 'onApplyAll'
  | 'taskbarButtons'
  | 'onTaskbarAction'
> &
  Pick<EzGridLocalState, 'setIsColumnConfigModalOpen'> & {
    showFilterBar: boolean;
    showTaskbar: boolean;
  }) {
  return (
    <>
      {showFilterBar && (
        <EzFilterBar
          filters={filters ?? []}
          onFilterChange={onFilterChange ?? (() => undefined)}
          onApplyAll={onApplyAll ?? (() => undefined)}
        />
      )}

      {showTaskbar && (
        <EzTaskbar
          buttons={taskbarButtons ?? []}
          onAction={(action) => {
            if (action === 'CONFIGURATOR') {
              setIsColumnConfigModalOpen(true);
            }
            onTaskbarAction?.(action);
          }}
        />
      )}
    </>
  );
}
