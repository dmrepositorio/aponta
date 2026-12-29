import { useState } from 'react';
import { History, PencilLine } from 'lucide-react';
import type {
  EstimateControls,
  EstimateRevision,
  TechnicalEstimate,
} from '../../hooks/useTechnicalEstimate';
import { formatDateTime } from '../../lib/formatDateTime';
import {
  EzAlert,
  EzButton,
  EzDialog,
  EzSpinner,
  EzProgressBar,
  EzTextArea,
  EzTextInput,
} from '../ds';
import { formatWorklogMinutes } from '../tickets/ticketWorklogsFormat';

function EstimateHistory({ history }: { history: EstimateRevision[] }) {
  if (!history.length) return null;
  return (
    <details className="border-t border-gray-200 pt-2">
      <summary className="ez-focus cursor-pointer text-sm font-medium text-brand-700">
        <History aria-hidden="true" className="mx-1 inline size-4" />
        Histórico da estimativa ({history.length})
      </summary>
      <ol className="mt-2 divide-y divide-gray-200">
        {history.map((revision, index) => (
          <li
            key={revision.createdAt + '-' + index}
            className="space-y-1 py-2 text-sm [overflow-wrap:anywhere]"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <strong className="font-semibold">
                {revision.previousMinutes === null
                  ? 'Inicial · '
                  : formatWorklogMinutes(revision.previousMinutes) + ' → '}
                {formatWorklogMinutes(revision.minutes)}
              </strong>
              <span className="text-xs text-gray-600">
                {revision.authorName} · {formatDateTime(revision.createdAt)}
              </span>
            </div>
            {revision.reason && <p>{revision.reason}</p>}
            <p className="text-xs text-gray-600">
              Prazo de solução ·{' '}
              {revision.previousDeadline
                ? formatDateTime(revision.previousDeadline)
                : 'Sem prazo'}{' '}
              →{' '}
              {revision.resolveDeadline
                ? formatDateTime(revision.resolveDeadline)
                : 'Sem prazo'}
            </p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function EstimateEditor({
  estimate,
  controls,
}: {
  estimate: TechnicalEstimate;
  controls: EstimateControls;
}) {
  const initial = estimate.minutes;
  const revising = initial !== null;
  const [hours, setHours] = useState(
    revising ? String(Math.floor(initial / 60)) : '',
  );
  const [minutes, setMinutes] = useState(revising ? String(initial % 60) : '');
  const [reason, setReason] = useState('');
  const total = Number(hours) * 60 + Number(minutes);
  const validDuration =
    /^\d*$/.test(hours) &&
    /^\d*$/.test(minutes) &&
    Number(minutes) < 60 &&
    total > 0 &&
    total <= 525600;
  const valid =
    validDuration &&
    (!revising || (reason.trim().length > 0 && total !== initial));
  const { change } = controls;
  return (
    <EzDialog
      open
      title={revising ? 'Revisar estimativa' : 'Estimativa técnica'}
      message={
        revising
          ? 'Informe a nova previsão total do chamado. A revisão ficará no histórico.'
          : 'Informe o esforço total previsto para o chamado. Depois de salvar, apenas o Gerente de Atendimento poderá revisar.'
      }
      confirmLabel={revising ? 'Salvar revisão' : 'Salvar estimativa'}
      confirmDisabled={!valid}
      confirmLoading={change.isPending}
      lockWhileLoading
      onCancel={controls.close}
      onConfirm={() =>
        change.mutate(
          revising
            ? { minutes: total, reason: reason.trim() }
            : { minutes: total },
        )
      }
    >
      <div className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <EzTextInput
            label="Horas"
            inputMode="numeric"
            placeholder="0"
            value={hours}
            onChange={(event) => setHours(event.target.value)}
          />
          <EzTextInput
            label="Minutos"
            inputMode="numeric"
            placeholder="00"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </div>
        {(hours || minutes) && !validDuration && (
          <p role="alert" className="text-sm text-red-700">
            Informe entre 1 minuto e 8.760 horas. Use de 0 a 59 nos minutos.
          </p>
        )}
        {revising && (
          <EzTextArea
            label="Justificativa"
            maxLength={2000}
            required
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
        {change.isError && (
          <EzAlert variant="error">
            Não foi possível salvar a estimativa. Confira a previsão atual e
            tente novamente.
          </EzAlert>
        )}
      </div>
    </EzDialog>
  );
}

const consumptionPercent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function EstimateConsumption({ estimate }: { estimate: TechnicalEstimate }) {
  const { minutes, consumedMinutes, pendingMinutes, resolveDeadline } =
    estimate;
  if (!minutes) return null;
  const ratio = consumedMinutes / minutes;
  const percentage = consumptionPercent.format(ratio);
  const balance = minutes - consumedMinutes;
  const exceeded = balance < 0;
  return (
    <div className="space-y-2 text-sm tabular-nums">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          Consumo
          <strong>{formatWorklogMinutes(consumedMinutes)}</strong>
          <strong className={exceeded ? 'text-red-700' : 'text-brand-700'}>
            {percentage}
          </strong>
        </span>
        <span
          className={exceeded ? 'font-semibold text-red-700' : 'font-medium'}
        >
          {exceeded ? 'Excedente de ' : 'Saldo de '}
          {formatWorklogMinutes(Math.abs(balance))}
        </span>
      </div>
      <EzProgressBar
        aria-label="Consumo da estimativa"
        aria-valuetext={percentage}
        value={ratio * 100}
        colorClass={exceeded ? 'bg-red-600' : 'bg-brand-600'}
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="flex flex-wrap gap-x-2">
          Prazo de solução
          <strong className="font-semibold">
            {resolveDeadline ? formatDateTime(resolveDeadline) : 'Sem prazo'}
          </strong>
        </span>
        <span className="text-xs text-gray-600">
          O tempo do cronômetro entra no consumo ao salvar o apontamento.
        </span>
      </div>
      {pendingMinutes > 0 && (
        <EzAlert variant="info">
          Já inclui {formatWorklogMinutes(pendingMinutes)} de consumo
          provisório, aguardando liberação.
        </EzAlert>
      )}
    </div>
  );
}

export function TechnicalEstimatePanel({
  controls,
}: {
  controls: EstimateControls;
}) {
  if (!controls.enabled) return null;
  const query = controls.estimate;
  if (query.isError)
    return (
      <EzAlert variant="warning">
        Não foi possível consultar a estimativa.
        <EzButton
          type="button"
          variant="tertiary"
          size="small"
          label="Tentar novamente"
          onClick={() => void query.refetch()}
        />
      </EzAlert>
    );
  if (!query.data) return <EzSpinner label="Consultando estimativa…" />;
  const estimate = query.data;
  const editable =
    estimate.minutes === null ? estimate.canCreate : estimate.canRevise;
  return (
    <section
      data-testid="technical-estimate"
      aria-label="Estimativa técnica"
      className="mb-4 space-y-3 rounded-control border border-gray-200 bg-surface p-4 text-gray-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-sm font-semibold">Estimativa técnica</h2>
          {estimate.minutes !== null ? (
            <strong className="text-lg tabular-nums">
              {formatWorklogMinutes(estimate.minutes)}
            </strong>
          ) : (
            <span className="text-sm text-gray-600">
              {estimate.canCreate
                ? 'Obrigatória antes de iniciar o trabalho.'
                : 'Aguardando a estimativa do responsável.'}
            </span>
          )}
        </div>
        {editable && (
          <EzButton
            size="small"
            type="button"
            leftIcon={PencilLine}
            variant={estimate.canCreate ? 'primary' : 'secondary'}
            label={
              estimate.canCreate ? 'Informar estimativa' : 'Revisar estimativa'
            }
            onClick={controls.edit}
          />
        )}
      </div>
      <EstimateConsumption estimate={estimate} />
      <EstimateHistory history={estimate.history} />
      {controls.editing && editable && (
        <EstimateEditor controls={controls} estimate={estimate} />
      )}
    </section>
  );
}
