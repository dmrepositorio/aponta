// Paginação da grade: linhas por página, faixa, página atual e anterior/próxima (issue 678).
import type { Table } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EzSelect } from './EzSelect';
import { cn } from './utils';

export function EzEntityGridPagination<T>({
  table,
  handlePageSizeChange,
  resolvedPageSizeOptions,
}: {
  table: Table<T>;
  handlePageSizeChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  resolvedPageSizeOptions: number[];
}) {
  const totalCount = table.getFilteredRowModel().rows.length;
  const currentPageIndex = table.getState().pagination.pageIndex;
  const currentPageSize = table.getState().pagination.pageSize;
  const recordStart =
    totalCount === 0 ? 0 : currentPageIndex * currentPageSize + 1;
  const recordEnd =
    totalCount === 0
      ? 0
      : Math.min((currentPageIndex + 1) * currentPageSize, totalCount);
  const recordCountText = `${recordStart}-${recordEnd} de ${totalCount}`;

  return (
    <div className="flex flex-col items-stretch gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <label
          htmlFor="ez-entity-grid-page-size-select"
          className="text-[13px] text-gray-500 select-none"
        >
          Linhas por página:
        </label>
        <EzSelect
          id="ez-entity-grid-page-size-select"
          aria-label="Linhas por página:"
          variant="compact"
          className="w-auto"
          value={table.getState().pagination.pageSize}
          onChange={handlePageSizeChange}
        >
          {resolvedPageSizeOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </EzSelect>
      </div>

      <div className="flex items-center gap-3">
        <span
          data-testid="ez-entity-grid-pagination-count"
          className="text-[13px] text-gray-500 font-medium select-none"
        >
          {recordCountText}
        </span>
        <span className="text-[13px] text-gray-500 select-none">
          Página {table.getState().pagination.pageIndex + 1} de{' '}
          {Math.max(table.getPageCount(), 1)}
        </span>
        <button
          type="button"
          aria-label="Página anterior"
          title="Página anterior"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
          className={cn(
            'inline-flex items-center justify-center h-11 w-11 sm:h-[32px] sm:w-[32px] rounded-[8px] text-gray-500 transition-colors',
            'hover:bg-gray-80 hover:text-gray-900',
            'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
          )}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Próxima página"
          title="Próxima página"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
          className={cn(
            'inline-flex items-center justify-center h-11 w-11 sm:h-[32px] sm:w-[32px] rounded-[8px] text-gray-500 transition-colors',
            'hover:bg-gray-80 hover:text-gray-900',
            'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
          )}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
