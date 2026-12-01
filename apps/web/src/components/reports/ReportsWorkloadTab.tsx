import type { useReportWorkload } from '../../hooks/useReports';
import { EzEmptyCard, EzGridWrapper, EzSpinner } from '../ds';
import {
  SortableTh,
  formatHours,
  nextSort,
  sortRows,
  type SortState,
} from './ReportsSortableTable';

// O estado da ordenação fica na ReportsPage, para sobreviver à troca de aba
// como antes da divisão; esta aba só recebe o valor e o setter.
export function ReportsWorkloadTab({
  workloadQ,
  workloadSort,
  setWorkloadSort,
}: {
  workloadQ: ReturnType<typeof useReportWorkload>;
  workloadSort: SortState;
  setWorkloadSort: (sort: SortState) => void;
}) {
  return (
    <>
      {workloadQ.isLoading && (
        <div className="flex justify-center p-4">
          <EzSpinner label="Carregando..." />
        </div>
      )}
      {!workloadQ.isLoading && workloadQ.data?.length === 0 && (
        <EzEmptyCard
          title="Nenhum apontamento registrado."
          description="Quando houver horas apontadas, elas aparecem aqui."
        />
      )}
      {workloadQ.data && workloadQ.data.length > 0 && (
        <EzGridWrapper tableLabel="Carga de trabalho por usuário">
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
            {sortRows(workloadQ.data, workloadSort, {
              agent: (item) => item.agentName,
              minutes: (item) => item.totalMinutes,
            }).map((item) => (
              <tr key={item.agentId} className="hover:bg-gray-90">
                <td className="px-4 py-3 font-medium text-gray-900">
                  {item.agentName}
                </td>
                <td className="px-4 py-3 text-right text-gray-500 tabular-nums">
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
                Total
              </th>
              <td className="px-4 py-3 text-right font-semibold text-gray-900 tabular-nums">
                {formatHours(
                  workloadQ.data.reduce(
                    (sum, item) => sum + item.totalMinutes,
                    0,
                  ),
                )}
              </td>
            </tr>
          </tfoot>
        </EzGridWrapper>
      )}
    </>
  );
}
