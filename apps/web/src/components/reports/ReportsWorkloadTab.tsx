import axios from 'axios';
import { Search } from 'lucide-react';
import { useRef, useState } from 'react';
import type { WorkloadItem, useReportWorkload } from '../../hooks/useReports';
import {
  EzAlert,
  EzButton,
  EzEmptyCard,
  EzGridWrapper,
  EzSpinner,
  EzTextInput,
} from '../ds';
import { searchKey } from '../ds/utils';
import { ReportExport } from './ReportExport';
import { workloadMinutes, workloadReport } from './financialReports';
import {
  SortableTh,
  formatHours,
  nextSort,
  sortRows,
  type SortState,
} from './ReportsSortableTable';

// O estado da ordenação fica na ReportsPage, para sobreviver à troca de aba
// como antes da divisão; esta aba só recebe o valor e o setter.

interface Ordering {
  workloadSort: SortState;
  setWorkloadSort: (sort: SortState) => void;
}
type WorkloadQuery = Pick<
  ReturnType<typeof useReportWorkload>,
  'data' | 'isLoading' | 'isFetching' | 'isError' | 'error'
> & { refetch: () => unknown };

export function ReportsWorkloadTab({
  workloadQ,
  ...ordering
}: Ordering & { workloadQ: WorkloadQuery }) {
  if (workloadQ.isError) {
    const denied =
      axios.isAxiosError(workloadQ.error) &&
      workloadQ.error.response?.status === 403;
    return (
      <EzAlert
        variant="error"
        action={
          denied ? undefined : (
            <EzButton
              variant="secondary"
              loading={workloadQ.isFetching}
              onClick={() => void workloadQ.refetch()}
            >
              Tentar de novo
            </EzButton>
          )
        }
      >
        {denied
          ? 'Você não tem permissão para ver a carga de trabalho.'
          : 'Não foi possível atualizar a carga de trabalho.'}
      </EzAlert>
    );
  }
  if (workloadQ.isLoading)
    return (
      <div className="flex justify-center p-4">
        <EzSpinner label="Carregando..." />
      </div>
    );
  if (!workloadQ.data?.length)
    return (
      <EzEmptyCard
        title="Nenhum apontamento registrado."
        description="Quando houver horas apontadas, elas aparecem aqui."
      />
    );
  return <WorkloadResults items={workloadQ.data} {...ordering} />;
}

function WorkloadResults({
  items,
  ...ordering
}: Ordering & { items: WorkloadItem[] }) {
  const [search, setSearch] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const filter = search.trim();
  const key = searchKey(filter);
  const rows = sortRows(
    key
      ? items.filter((item) => searchKey(item.agentName).includes(key))
      : items,
    ordering.workloadSort,
    {
      agent: (item) => item.agentName,
      minutes: (item) => item.totalMinutes,
    },
  );
  function restoreOrder() {
    panel.current
      ?.querySelector<HTMLButtonElement>('th[aria-sort] button')
      ?.focus();
    ordering.setWorkloadSort(null);
  }
  return (
    <section ref={panel} className="workload-report space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 max-w-sm flex-auto">
          <EzTextInput
            ref={input}
            label="Buscar atendente"
            type="search"
            leftIcon={<Search aria-hidden="true" size={16} />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {search && (
          <EzButton
            variant="tertiary"
            onClick={() => {
              setSearch('');
              input.current?.focus();
            }}
          >
            Limpar busca
          </EzButton>
        )}
        {rows.length > 0 && (
          <div className="ml-auto flex flex-wrap justify-end gap-2 [&_button]:min-h-11">
            <EzButton
              variant="secondary"
              size="small"
              disabled={!ordering.workloadSort}
              onClick={restoreOrder}
            >
              Restaurar ordem
            </EzButton>
            <ReportExport
              count={rows.length}
              report={() => workloadReport(rows, filter)}
            />
          </div>
        )}
      </div>
      <p role="status" className="text-sm text-gray-700">
        Todo o histórico disponível ·{' '}
        {rows.length === 0
          ? 'Nenhum atendente encontrado'
          : rows.length === 1
            ? '1 atendente'
            : rows.length + ' atendentes'}
      </p>
      {rows.length > 0 && (
        <WorkloadTable rows={rows} filtered={!!filter} {...ordering} />
      )}
    </section>
  );
}

function WorkloadTable({
  rows,
  filtered,
  workloadSort,
  setWorkloadSort,
}: Ordering & { rows: WorkloadItem[]; filtered: boolean }) {
  return (
    <EzGridWrapper
      tableClassName="workload-table table-fixed sm:min-w-0 text-sm [overflow-wrap:anywhere] [&_thead_th]:py-1 [&_thead_button]:min-h-11 [&_thead_button]:max-w-full [&_thead_svg]:shrink-0"
      tableLabel="Carga de trabalho por usuário"
    >
      <thead className="bg-gray-90">
        <tr>
          <SortableTh
            columnKey="agent"
            label="Atendente"
            sort={workloadSort}
            onSort={(key) => setWorkloadSort(nextSort(workloadSort, key))}
          />
          <SortableTh
            columnKey="minutes"
            label="Tempo Apontado"
            align="right"
            sort={workloadSort}
            onSort={(key) => setWorkloadSort(nextSort(workloadSort, key))}
          />
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rows.map((item) => (
          <tr key={item.agentId} className="hover:bg-gray-90">
            <td className="px-4 py-3 font-medium text-gray-900">
              {item.agentName}
            </td>
            <td className="px-4 py-3 text-right text-gray-700 tabular-nums">
              {formatHours(item.totalMinutes)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot className="border-t-2 border-gray-200 bg-gray-90">
        <tr>
          <th
            scope="row"
            className="px-4 py-3 text-left font-semibold text-gray-900"
          >
            {filtered ? 'Total filtrado' : 'Total'}
          </th>
          <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
            {formatHours(workloadMinutes(rows))}
          </td>
        </tr>
      </tfoot>
    </EzGridWrapper>
  );
}
