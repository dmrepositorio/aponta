// Paginação da grade: linhas por página, faixa, página atual e anterior/próxima (issue 678).
import type { Table } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EzSelect } from './EzSelect';
import { useLayoutEffect, useRef } from 'react';

const pageButton =
  'ez-focus ez-touch-target inline-flex shrink-0 items-center justify-center h-11 w-11 sm:h-[32px] sm:w-[32px] rounded-[8px] text-gray-700 transition-colors hover:bg-gray-80 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none';

export function EzEntityGridPagination<T>({
  table,
  tableLabel,
  handlePageSizeChange,
  resolvedPageSizeOptions,
}: {
  table: Table<T>;
  tableLabel?: string;
  handlePageSizeChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  resolvedPageSizeOptions: number[];
}) {
  return (
    <EzGridPagination
      tableLabel={tableLabel}
      totalCount={table.getFilteredRowModel().rows.length}
      currentPageIndex={table.getState().pagination.pageIndex}
      currentPageSize={table.getState().pagination.pageSize}
      pageCount={table.getPageCount()}
      handlePageSizeChange={handlePageSizeChange}
      resolvedPageSizeOptions={resolvedPageSizeOptions}
      onPrevious={() => table.previousPage()}
      onNext={() => table.nextPage()}
      canPrevious={table.getCanPreviousPage()}
      canNext={table.getCanNextPage()}
    />
  );
}

// As listas remotas recebem a faixa da API. Não filtrar ou paginar os registros novamente.
export function EzGridPagination({
  tableLabel,
  currentPageIndex,
  currentPageSize,
  totalCount,
  pageCount,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
  handlePageSizeChange,
  resolvedPageSizeOptions,
  busy = false,
}: {
  tableLabel?: string;
  currentPageIndex: number;
  currentPageSize: number;
  totalCount: number;
  pageCount: number;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  handlePageSizeChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  resolvedPageSizeOptions: number[];
  busy?: boolean;
}) {
  const recordStart =
    totalCount === 0 ? 0 : currentPageIndex * currentPageSize + 1;
  const recordEnd =
    totalCount === 0
      ? 0
      : Math.min((currentPageIndex + 1) * currentPageSize, totalCount);
  const recordCountText = `${recordStart}-${recordEnd} de ${totalCount}`;

  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const activated = useRef<HTMLButtonElement | null>(null);

  // No limite, o navegador tira o foco do botão desabilitado. Filtros externos não devem mover o foco.
  useLayoutEffect(() => {
    if (activated.current?.disabled) {
      const available = activated.current === next.current ? previous : next;
      available.current?.focus();
    }
    activated.current = null;
  }, [currentPageIndex]);

  return (
    <nav
      aria-label={
        tableLabel ? `Paginação de ${tableLabel}` : 'Paginação da grade'
      }
      className="flex min-w-0 flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
    >
      <EzSelect
        label="Linhas por página:"
        variant="compact"
        className="w-auto flex-row flex-wrap items-center gap-2 [@media(pointer:coarse)]:[&_[role=combobox]]:min-h-11"
        value={currentPageSize}
        onChange={handlePageSizeChange}
      >
        {resolvedPageSizeOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </EzSelect>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="flex flex-col gap-1 text-[13px] text-gray-700 sm:flex-row sm:flex-wrap sm:gap-3"
        >
          <span
            data-testid="ez-entity-grid-pagination-count"
            className="font-medium"
          >
            {recordCountText}
          </span>
          <span>
            Página {currentPageIndex + 1} de {Math.max(pageCount, 1)}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            ref={previous}
            type="button"
            aria-label="Página anterior"
            title="Página anterior"
            disabled={!canPrevious}
            aria-disabled={busy || undefined}
            onClick={(event) => {
              if (busy) return;
              activated.current = event.currentTarget;
              onPrevious();
            }}
            className={pageButton}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            ref={next}
            type="button"
            aria-label="Próxima página"
            title="Próxima página"
            disabled={!canNext}
            aria-disabled={busy || undefined}
            onClick={(event) => {
              if (busy) return;
              activated.current = event.currentTarget;
              onNext();
            }}
            className={pageButton}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  );
}
