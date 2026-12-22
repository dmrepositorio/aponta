import type { TicketsMeta } from '../../hooks/useTickets';
import { ticketPageSizes } from '../../lib/ticketFilterParams';
import { EzGridPagination } from '../ds/EzEntityGridPagination';

export function TicketListPagination({
  meta,
  page,
  busy,
  onChange,
}: {
  meta: TicketsMeta;
  page: number;
  busy?: boolean;
  onChange: (page: number, limit: number) => void;
}) {
  const { limit = 20, total, totalPages } = meta;
  const lastPage = Math.max(totalPages, 1);
  if (total <= ticketPageSizes[0] && lastPage === 1 && limit === 20) {
    return (
      <p className="pt-2 text-sm text-gray-500">
        {total} {total === 1 ? 'chamado' : 'chamados'}
      </p>
    );
  }
  return (
    <EzGridPagination
      tableLabel="chamados"
      totalCount={total}
      currentPageIndex={Math.min(meta.page, lastPage) - 1}
      currentPageSize={limit}
      pageCount={lastPage}
      resolvedPageSizeOptions={ticketPageSizes}
      handlePageSizeChange={(event) => onChange(1, Number(event.target.value))}
      busy={busy}
      canPrevious={page > 1}
      canNext={page < lastPage}
      onPrevious={() => onChange(page - 1, limit)}
      onNext={() => onChange(page + 1, limit)}
    />
  );
}
