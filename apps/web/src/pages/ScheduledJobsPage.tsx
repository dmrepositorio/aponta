import { useEffect, useId, useState } from 'react';
import {
  EzAlert,
  EzButton,
  EzCardItem,
  EzCheck,
  EzDialog,
  EzEmptyCard,
  EzGridWrapper,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
  EzTag,
  EzTextInput,
  EzToast,
} from '../components/ds';
import {
  JobRun,
  ScheduledJob,
  useScheduledJobs,
  useUpdateScheduledJob,
} from '../hooks/useScheduledJobs';
import './scheduledJobs.css';
import { validateCron } from '../lib/cron';

const JOB_LABELS: Record<string, string> = {
  HEARTBEAT: 'Verificação do agendador',
  WORKLOG_AUTOCLOSE: 'Fechamento automático de cronômetros',
};
const RUN_STATUS: Record<
  JobRun['status'],
  { label: string; variant: 'petroleum' | 'green' | 'red' }
> = {
  RUNNING: { label: 'Em execução', variant: 'petroleum' },
  SUCCESS: { label: 'Sucesso', variant: 'green' },
  FAILED: { label: 'Falhou', variant: 'red' },
};
const TOAST_MS = 4000;

const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
/** Data com o fuso explícito; o texto de ausência diz o motivo em vez de "—". */
const whenWithZone = (iso: string | null, empty: string) =>
  iso ? `${when(iso)} (Brasília)` : empty;

function errorMessage(error: unknown): string {
  const message = (
    error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;
  return (
    (Array.isArray(message) ? message.join(' ') : message) ||
    'Não foi possível salvar a tarefa.'
  );
}

function RunError({ message }: { message: string | null }) {
  const [expanded, setExpanded] = useState(false);
  const messageId = useId();
  if (!message) return '—';
  if (message.length <= 60 && !message.includes('\n')) return message;

  return (
    <div>
      <span
        id={messageId}
        title={message}
        className={expanded ? 'block whitespace-pre-wrap' : 'block truncate'}
      >
        {message}
      </span>
      <EzButton
        type="button"
        variant="tertiary"
        size="small"
        aria-expanded={expanded}
        aria-controls={messageId}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? 'Recolher erro' : 'Ver erro'}
      </EzButton>
    </div>
  );
}

const runColumns = [
  { label: 'Início (Brasília)', render: (run: JobRun) => when(run.startedAt) },
  {
    label: 'Estado',
    render: (run: JobRun) => <EzTag {...RUN_STATUS[run.status]} />,
  },
  { label: 'Tentativa', render: (run: JobRun) => run.attempt },
  { label: 'Erro', render: (run: JobRun) => <RunError message={run.error} /> },
];

function JobCard({ job }: { job: ScheduledJob }) {
  const label = JOB_LABELS[job.type] ?? job.type;
  const update = useUpdateScheduledJob();
  const [cron, setCron] = useState(job.cron);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmingDisable, setConfirmingDisable] = useState(false);

  // O servidor é a fonte do valor salvo: quando ele muda, o campo acompanha.
  useEffect(() => setCron(job.cron), [job.cron]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const save = (
    body: { cron?: string; enabled?: boolean },
    success: string,
  ) => {
    setError(null);
    update.mutate(
      { type: job.type, ...body },
      {
        onSuccess: () => setNotice(success),
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  const cronError = validateCron(cron);
  const cronDirty = cron.trim() !== job.cron.trim();
  const cannotSave = !cronDirty || cronError !== null;
  const saveReason = cronError ?? 'Sem alterações para salvar.';

  const runsCaption =
    job.runs.length === 1
      ? `Execução mais recente de ${label}`
      : `Últimas ${job.runs.length} execuções de ${label}`;

  return (
    <EzCardItem flat className="scheduled-job space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-gray-900">{label}</h2>
        <EzCheck
          label="Ativa"
          aria-label={`Ativa: ${label}`}
          checked={job.enabled}
          disabled={update.isPending}
          onChange={() =>
            job.enabled
              ? setConfirmingDisable(true)
              : save({ enabled: true }, 'Tarefa ativada.')
          }
        />
      </div>
      <div className="job-settings flex flex-wrap items-start gap-3">
        <EzTextInput
          className="min-w-0 flex-[1_1_18rem] max-w-md"
          id={`cron-${job.type}`}
          label={`Cron de ${label}`}
          message={
            cronDirty && cronError
              ? cronError
              : 'Minuto hora dia mês dia-da-semana'
          }
          hasError={cronDirty && cronError !== null}
          value={cron}
          onChange={(e) => setCron(e.target.value)}
        />
        <EzButton
          size="medium"
          aria-label={`Salvar cron de ${label}`}
          disabled={cannotSave}
          disabledReason={
            cannotSave && !update.isPending ? saveReason : undefined
          }
          loading={update.isPending}
          onClick={() => save({ cron: cron.trim() }, 'Cron salvo.')}
        >
          Salvar
        </EzButton>
        {cronDirty && (
          <span className="self-center text-[13px] text-gray-600">
            Alterações não salvas
          </span>
        )}
      </div>
      {error && <EzAlert variant="error">{error}</EzAlert>}
      <p className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-gray-600">
        <span>
          Próxima execução:{' '}
          {job.enabled ? whenWithZone(job.nextRunAt, '—') : 'Desativada'}
        </span>
        <span>
          Última execução: {whenWithZone(job.lastRunAt, 'Nunca executada')}
        </span>
      </p>
      {job.runs.length > 0 && (
        // O cartão em volta já tem borda e cantos: o wrapper entra sem os dele (#700).
        <EzGridWrapper
          tableLabel={runsCaption}
          tableClassName="job-runs sm:min-w-0 table-fixed"
          className="rounded-none border-0 text-[13px]"
        >
          <caption className="pb-1 text-left text-[13px] text-gray-600">
            {runsCaption}
          </caption>
          <thead>
            <tr className="text-gray-600">
              {runColumns.map(({ label }) => (
                <th key={label} scope="col" className="py-2">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {job.runs.map((run) => (
              <tr key={run.id} className="border-t border-gray-100">
                {runColumns.map(({ label, render }) => (
                  <td key={label} className="py-2 align-top">
                    <span className="job-field" aria-hidden="true">
                      {label}
                    </span>
                    <div className="min-w-0">{render(run)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </EzGridWrapper>
      )}
      <EzDialog
        open={confirmingDisable}
        variant="danger"
        title="Desativar tarefa agendada?"
        message={`A tarefa "${label}" deixa de rodar até ser ativada de novo.`}
        onCancel={() => setConfirmingDisable(false)}
        onConfirm={() => {
          setConfirmingDisable(false);
          save({ enabled: false }, 'Tarefa desativada.');
        }}
      />
      {notice && (
        <div className="pointer-events-none fixed right-4 top-4 z-40 w-[calc(100%-2rem)] max-w-sm">
          <EzToast
            variant="success"
            title={notice}
            description={label}
            onClose={() => setNotice(null)}
          />
        </div>
      )}
    </EzCardItem>
  );
}

export function ScheduledJobsPage() {
  const { data: jobs, isLoading, isError } = useScheduledJobs();
  return (
    <EzPageLayout header={<EzPageHeader title="Tarefas agendadas" />}>
      {isLoading ? (
        <div className="p-8">
          <EzSpinner label="Carregando tarefas…" />
        </div>
      ) : isError ? (
        <EzAlert variant="error">
          Erro ao carregar as tarefas agendadas.
        </EzAlert>
      ) : !jobs || jobs.length === 0 ? (
        <EzEmptyCard
          title="Nenhuma tarefa agendada."
          description="As tarefas são criadas pelo sistema."
        />
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <JobCard key={job.type} job={job} />
          ))}
        </div>
      )}
    </EzPageLayout>
  );
}

export default ScheduledJobsPage;
