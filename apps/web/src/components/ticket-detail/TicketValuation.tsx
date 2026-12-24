import { useWorklogs, type Worklog } from '../../hooks/useWorklogs';
import { formatCents } from '../../lib/moneyCents';
import { EzAlert, EzButton, EzSpinner } from '../ds';
import {
  formatWorklogDate,
  formatWorklogMinutes,
  valuationTypeLabels,
} from '../tickets/ticketWorklogsFormat';

function recordedValue(log: Worklog) {
  const free =
    !log.billable ||
    log.valuationType === 'BONUS' ||
    log.valuationType === 'GUARANTEE';
  const segments = log.valuationSnapshot?.segments ?? [];
  // Como em customer-billing.appendEntries, os ciclos substituem o agregado do lançamento.
  const amounts = free
    ? [0]
    : segments.length
      ? segments.map((segment) => segment.amountCents)
      : [
          log.valueCents ??
            (log.value == null ? null : Math.round(log.value * 100)),
        ];
  const known = amounts.filter(
    (amount): amount is number =>
      amount != null && Number.isSafeInteger(amount) && amount >= 0,
  );
  const covered = segments.reduce(
    (sum, item) => sum + (item.coveredMinutes ?? 0),
    0,
  );
  const excess = segments.reduce(
    (sum, item) => sum + (item.excessMinutes ?? 0),
    0,
  );
  return {
    log,
    covered,
    excess,
    cents: known.length ? known.reduce((sum, value) => sum + value, 0) : null,
    partial: known.length !== amounts.length,
  };
}

function ValuationList({ logs }: { logs: Worklog[] }) {
  if (!logs.length)
    return (
      <p className="rounded-control border border-dashed border-gray-200 p-6 text-center text-sm text-gray-600">
        Nenhum apontamento registrado neste chamado.
      </p>
    );
  const rows = logs.map(recordedValue);
  const partial = rows.some((row) => row.partial);
  const total = rows.reduce((sum, row) => sum + (row.cents ?? 0), 0);
  const known = rows.some((row) => row.cents !== null);
  return (
    <>
      <div className="rounded-control border border-gray-200 bg-gray-80 p-4">
        <p className="text-sm text-gray-600">
          {partial ? 'Subtotal conhecido' : 'Total dos apontamentos'}
        </p>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">
          {known ? formatCents(total) : 'A definir'}
        </p>
        <p className="mt-2 text-sm text-gray-600">
          A mensalidade entra no faturamento do cliente uma vez por ciclo.
        </p>
        {rows.some(({ log }) => log.approvalStatus === 'PENDING') && (
          <p className="mt-1 text-sm text-gray-700">
            A soma inclui apontamentos que aguardam aprovação.
          </p>
        )}
      </div>
      <ul
        aria-label="Valores por apontamento"
        className="divide-y divide-gray-200"
      >
        {rows.map(({ log, cents, partial, covered, excess }) => {
          const label =
            !log.billable && !['GUARANTEE', 'BONUS'].includes(log.valuationType)
              ? 'Não faturável'
              : valuationTypeLabels[log.valuationType];
          return (
            <li
              key={log.id}
              className="flex flex-wrap items-start justify-between gap-2 py-4 text-sm [overflow-wrap:anywhere]"
            >
              <div className="min-w-0 flex-[1_1_15rem] space-y-1 text-gray-600">
                <p className="font-medium text-gray-900">
                  {label}
                  {log.valuationSnapshot?.contractName &&
                    ' · ' + log.valuationSnapshot.contractName}
                </p>
                <p>
                  {formatWorklogDate(log)} · {log.author?.name || 'Técnico'} ·{' '}
                  {formatWorklogMinutes(log.minutes)}
                </p>
                {(covered > 0 || excess > 0) && (
                  <p>
                    {formatWorklogMinutes(covered)} de franquia ·{' '}
                    {formatWorklogMinutes(excess)} excedentes
                  </p>
                )}
                {log.approvalStatus === 'PENDING' && (
                  <p className="font-medium text-gray-800">
                    Aguardando aprovação
                  </p>
                )}
              </div>
              <div className="font-semibold tabular-nums text-gray-900">
                {cents == null ? 'Sem valor definido' : formatCents(cents)}
                {partial && cents !== null && (
                  <p className="text-xs font-normal text-gray-600">
                    Valor parcial
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function TicketValuation({ ticketId }: { ticketId: string }) {
  const query = useWorklogs(ticketId);
  return (
    <section data-testid="tab-panel-valorizacao" className="space-y-4">
      <h2 className="text-base font-semibold text-gray-900">Valorização</h2>
      {query.isPending ? (
        <EzSpinner label="Carregando valores…" />
      ) : query.isError ? (
        <div className="space-y-3">
          <EzAlert variant="error">
            Não foi possível consultar os valores.
          </EzAlert>
          <EzButton
            label="Tentar novamente"
            variant="secondary"
            onClick={() => void query.refetch()}
          />
        </div>
      ) : (
        <ValuationList logs={query.data} />
      )}
    </section>
  );
}
