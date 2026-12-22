// Colunas de número da linha e de seleção, à frente das colunas da tela (issue 678; era o corpo do
// `useMemo` de `resolvedColumns`).
import type { ColumnDef } from '@tanstack/react-table';

export function resolveEzGridColumns<T>(
  columns: ColumnDef<T>[],
  {
    selectable,
    showRowNumbers,
    rowNumberLabel,
    compactBelowSm,
  }: {
    selectable: boolean;
    showRowNumbers: boolean;
    rowNumberLabel: string;
    compactBelowSm: boolean;
  },
): ColumnDef<T>[] {
  const leadingCols: ColumnDef<T>[] = [];
  if (showRowNumbers) {
    leadingCols.push({
      id: '__rowNumber__',
      meta: compactBelowSm ? { hideBelowSm: true } : undefined,
      enableSorting: false,
      enableResizing: false,
      size: 56,
      minSize: 56,
      maxSize: 56,
      header: () => (
        <span className="text-gray-400 font-mono text-[11px] select-none text-center block min-w-6">
          {rowNumberLabel}
        </span>
      ),
      cell: ({ row }) => (
        <span
          className="text-gray-400 font-mono text-[11px] select-none text-center block w-6"
          data-testid="ez-grid-row-number"
        >
          {row.index + 1}
        </span>
      ),
    });
  }
  if (selectable) {
    leadingCols.push({
      id: 'select',
      meta: compactBelowSm ? { hideBelowSm: true } : undefined,
      enableSorting: false,
      enableResizing: false,
      size: 44,
      minSize: 44,
      maxSize: 44,
      header: ({ table }) => (
        <label className="ez-touch-target inline-flex items-center justify-center align-middle [@media(pointer:coarse)]:-mx-3.5">
          <input
            type="checkbox"
            aria-label="Selecionar todas as linhas"
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
            className="w-4 h-4 rounded border-gray-300 text-brand-600 accent-brand-600 ez-focus"
          />
        </label>
      ),
      cell: ({ row }) => (
        <label className="ez-touch-target inline-flex items-center justify-center align-middle [@media(pointer:coarse)]:-mx-3.5">
          <input
            type="checkbox"
            aria-label="Selecionar linha"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            className="w-4 h-4 rounded border-gray-300 text-brand-600 accent-brand-600 ez-focus"
          />
        </label>
      ),
    });
  }
  return [...leadingCols, ...columns];
}
