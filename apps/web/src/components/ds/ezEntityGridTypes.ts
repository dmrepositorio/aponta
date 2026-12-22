// Props do `EzEntityGrid` e o `meta` de coluna que ele lê (issue 676). O `EzEntityGrid.tsx` reexporta
// `EzEntityGridProps`, que o barrel do DS publica.
import type { HTMLAttributes } from 'react';
import type { ColumnDef, RowData } from '@tanstack/react-table';
import type { EzTaskbarButton } from './EzTaskbar';
import type { FilterDef } from './EzFilterBar';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** One line with ellipsis; the full text goes in `title`. The column `size` is its maximum width. */
    truncate?: boolean;
    /** Right-aligns header and cells, with tabular numerals (counts, amounts). */
    align?: 'right';
    /** Hidden below 640 px. */
    hideBelowSm?: boolean;
  }
}

/**
 * Generic, server-agnostic data grid built by composing the existing DS
 * primitives (`EzGridWrapper` + `@tanstack/react-table`, `EzTaskbar` and
 * `EzFilterBar`). Mirrors the visual behavior and UX of Sankhya's `snk-grid`
 * (sortable columns, row selection, taskbar, Excel-style column filters,
 * persistent horizontal scrollbar, status bar metrics, AG Grid corner menu,
 * grid statistics modal and column configurator) WITHOUT any coupling to
 * `SnkApplication` / `DataUnit` / `configName` — the screen owns `data`/`columns`
 * and reacts to the callbacks below.
 */
export type EzEntityGridProps<T> = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children'
> & {
  /** Column definitions, in the exact shape expected by `@tanstack/react-table`. */
  columns: ColumnDef<T>[];
  /** Nome acessível da tabela (obrigatório); repassado ao `EzGridWrapper`. */
  tableLabel: string;
  /** Rows rendered by the grid. */
  data: T[];
  /** Chave estável para preservar a seleção entre páginas e descartar linhas filtradas. */
  getRowId?: (row: T) => string;
  /** Ordered list of taskbar button identifiers (see `EzTaskbar`). Omit to hide the taskbar. */
  taskbarButtons?: EzTaskbarButton[];
  /** Called with the button identifier whenever a taskbar action is clicked. */
  onTaskbarAction?: (action: string) => void;
  /** Full list of filters (see `EzFilterBar`). Omit to hide the filter bar. */
  filters?: FilterDef[];
  /** Called with the single updated filter from the filter bar's quick-edit popover. */
  onFilterChange?: (filter: FilterDef) => void;
  /** Called with the full filters list when the user applies changes in the filter modal. */
  onApplyAll?: (filters: FilterDef[]) => void;
  /** Enables a leading checkbox column for multi-row selection. @default false */
  selectable?: boolean;
  /** Enables a leading row number column (#) displaying the 1-based index of each row (Sankhya ERP parity). @default false */
  showRowNumbers?: boolean;
  /** Called with the currently selected rows (original data items) whenever the selection changes. */
  onSelectionChange?: (rows: T[]) => void;
  /** Duplo clique numa linha de dados (não nas linhas de grupo); recebe o item original. */
  onRowDoubleClick?: (row: T) => void;
  /** Number of rows per page. Omit to render every row without pagination controls. */
  pageSize?: number;
  /** Available page size choices in the rich pagination dropdown. @default [5, 10, 20, 50, 100] */
  pageSizeOptions?: number[];
  /** Callback fired whenever the user changes the page size via the dropdown selector. */
  onPageSizeChange?: (newPageSize: number) => void;
  /**
   * Chamado com a faixa visível e o total filtrado (`{ inicio, fim, total }`, 1-based; zeros quando
   * não há linhas) na montagem e sempre que algum deles muda (página, tamanho, filtros, dados).
   * Permite à toolbar do consumidor mostrar o mesmo contador do rodapé. O rodapé não muda.
   */
  onPaginationInfoChange?: (info: {
    inicio: number;
    fim: number;
    total: number;
  }) => void;
  /**
   * Whether to display the persistent AG Grid style horizontal scrollbar on overflow.
   * @default true
   */
  showHorizontalScrollbar?: boolean;
  /**
   * Forces the horizontal scrollbar to always show regardless of measured overflow.
   * Useful in tests and Storybook.
   * @default false
   */
  alwaysShowHorizontalScrollbar?: boolean;
  /**
   * Maps a column id to an aggregation to show in a footer row (e.g. `{ amount: 'sum' }`).
   * Omit to hide the footer row entirely. Values are formatted as pt-BR currency-style numbers
   * (2 decimal places, comma separator) to match Sankhya's financial grids.
   */
  footerAggregations?: Record<string, 'sum' | 'avg' | 'min' | 'max' | 'count'>;
  /**
   * Column ids to pin to the left and/or right edge of the grid (mirrors AG Grid's `pinned`
   * columns in Sankhya's financial screens, e.g. keeping an "amount" column visible while
   * scrolling horizontally). Supports multiple columns per side — each gets a cumulative
   * `left`/`right` offset measured from the rendered header widths, so a 2nd pinned column
   * sticks right after the 1st instead of overlapping it. Pinned cells get `position: sticky`
   * plus a `data-pinned` attribute so consumers can style the sticky boundary (shadow/border)
   * if desired. Omit to keep the original column order with no pinning.
   */
  pinnedColumns?: { left?: string[]; right?: string[] };
  /**
   * Column ids to group rows by, in order (mirrors AG Grid's row grouping in Sankhya's
   * financial screens, e.g. grouping entries by "category" or "status"). Groups render as a
   * collapsed summary row (label + row count) that expands on click to reveal its leaf rows —
   * only one level of grouping is supported (`groupBy[0]`); extra ids are accepted but ignored,
   * matching table-core's own fallback for unknown column ids. Omit to render flat rows as usual.
   */
  groupBy?: string[];
  /**
   * Vertical row density.
   * - `compact`: ~20-25px row height (`py-1` on cells, `py-1.5` on headers), matches Sankhya ERP grid density.
   * - `comfortable`: ~40-48px row height (`py-3`).
   * @default 'compact'
   */
  density?: 'compact' | 'comfortable';
  /**
   * Enables Excel-style column filters (funnel icon on header) with distinct values checklist.
   * @default true
   */
  enableColumnFilters?: boolean;
  /**
   * Displays the bottom status bar with row counts and selection metrics (Sankhya / Excel parity).
   * @default true
   */
  showStatusBar?: boolean;
  /**
   * Enables the AG Grid corner menu button in the top right of the table (Sankhya parity).
   * @default true
   */
  showGridCornerMenu?: boolean;
  /**
   * Enables the column header dropdown menu with sort, filter, pin, and group options (Sankhya parity).
   * @default true
   */
  enableColumnMenu?: boolean;
  /**
   * Shows the "Agrupar por este campo" entry in the column header menu.
   * @default true
   */
  enableColumnGrouping?: boolean;
  /**
   * Header label of the row number column (when `showRowNumbers` is on).
   * @default '#'
   */
  rowNumberLabel?: string;
  /**
   * Hides the row number and selection columns below 640 px so the data columns fit a phone.
   * @default false
   */
  compactBelowSm?: boolean;
  /**
   * Enables zebra striping on alternating rows (Sankhya parity).
   * @default true
   */
  zebraStriping?: boolean;
  /**
   * Enables keyboard navigation across rows (ArrowUp / ArrowDown, Space to select).
   * @default true
   */
  enableKeyboardNavigation?: boolean;
  /**
   * Initial column visibility configuration (map of column id to boolean).
   */
  initialColumnVisibility?: Record<string, boolean>;
  /**
   * Enables dragging column headers to reorder columns in the grid (Sankhya parity).
   * @default true
   */
  enableColumnReorder?: boolean;
  /**
   * Custom column order (list of column ids).
   */
  columnOrder?: string[];
  /**
   * Callback fired when column order changes via drag-and-drop.
   */
  onColumnOrderChange?: (newOrder: string[]) => void;
  /**
   * Enables dragging the column header's right edge to resize columns (Sankhya parity).
   * @default true
   */
  enableColumnResize?: boolean;
  /**
   * Custom column sizing (map of column id to width in pixels).
   */
  columnSizing?: Record<string, number>;
  /**
   * Callback fired when column sizing changes via drag resize.
   */
  onColumnSizingChange?: (sizing: Record<string, number>) => void;
};
