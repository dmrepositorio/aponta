import { FormEvent, useRef, useState } from 'react';
import './vaultAudit.css';
import axios from 'axios';
import { Search } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  useVaultAudit,
  useVaultAgents,
  VaultAuditFilters,
  VaultAuditLogEntry,
  CredentialAction,
} from '../hooks/useVaultAudit';
import {
  EzAlert,
  EzButton,
  EzCardItem,
  EzComboBox,
  EzDateInput,
  EzEmptyCard,
  EzGridWrapper,
  EzPageHeader,
  EzPageLayout,
  EzPagination,
  EzSpinner,
  EzTextInput,
} from '../components/ds';
// O EzEmptyCard do barrel (EzCardItem) não tem variant de erro nem onRetry; o standalone tem.
import { EzEmptyCard as EzErrorCard } from '../components/ds/EzEmptyCard';
import { brasiliaDayEndIso, brasiliaDayStartIso } from '../lib/billingTime';
import { formatDateTime } from '../lib/formatDateTime';

const PAGE_SIZE = 20;

/**
 * Rótulos das ações (pt-BR), em paridade com o Tiflux. Só entram as ações que
 * têm emissor real no cofre do Aponta: "Restaurou a senha", "Viu o histórico"
 * e "Abriu um anexo" da tela de referência do Tiflux não têm funcionalidade
 * correspondente aqui (sem histórico de versões nem anexos) e ficam de fora
 * deste filtro, conforme a nota "fora do escopo" da especificação.
 */
const ACTION_LABELS: Record<CredentialAction, string> = {
  CREATE_FOLDER: 'Criou a pasta',
  DELETE_FOLDER: 'Excluiu a pasta',
  CREATE_CREDENTIAL: 'Criou a senha',
  UPDATE_CREDENTIAL: 'Alterou a senha',
  DELETE_CREDENTIAL: 'Excluiu a senha',
  REVEAL_CREDENTIAL: 'Revelou a senha',
  COPY_USERNAME: 'Copiou o usuário',
  COPY_PASSWORD: 'Copiou a senha',
};

const ACTION_OPTIONS = Object.entries(ACTION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

interface DraftFilters {
  from: string;
  to: string;
  actorId: string;
  action: string;
  query: string;
}

const EMPTY_FILTERS: DraftFilters = {
  from: '',
  to: '',
  actorId: '',
  action: '',
  query: '',
};

/** Uma ação que a API passe a emitir sem rótulo aqui não pode vazar o código técnico para a tela. */
function actionLabel(action: string) {
  return (
    ACTION_LABELS[action as CredentialAction] ?? `Ação desconhecida (${action})`
  );
}

function formatDay(day: string) {
  const [year, month, date] = day.split('-');
  return `${date}/${month}/${year}`;
}

/** Filtros aplicados em texto, para o usuário saber de qual consulta é a tabela. */
function describeFilters(
  filters: DraftFilters,
  agentName: (id: string) => string,
) {
  const parts = [
    filters.from && `de ${formatDay(filters.from)}`,
    filters.to && `até ${formatDay(filters.to)}`,
    filters.actorId && `atendente ${agentName(filters.actorId)}`,
    filters.action && `ação ${actionLabel(filters.action)}`,
    filters.query && `busca "${filters.query}"`,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'nenhum';
}

export function VaultAuditPage() {
  const navigate = useNavigate();
  const fromVault = useLocation().state?.fromVault === true;
  // Rascunho: o que está digitado. Aplicado: o que gerou a tabela (null = ainda não consultou).
  const [draft, setDraft] = useState<DraftFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<DraftFilters | null>(null);
  const [page, setPage] = useState(1);

  const endDate = useRef<HTMLInputElement>(null);
  const inverted = Boolean(draft.from && draft.to && draft.from > draft.to);

  const setField = (field: keyof DraftFilters) => (value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const agentsQuery = useVaultAgents();

  const agents = agentsQuery.data ?? [];
  const agentName = (id: string) =>
    agents.find((agent) => agent.id === id)?.name ?? 'Nome indisponível';

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (inverted) {
      endDate.current?.focus();
      return;
    }
    setPage(1);
    setApplied({ ...draft, query: draft.query.trim() });
  };

  const handleClear = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(null);
    setPage(1);
  };

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title="Auditoria do Cofre de Senhas"
          showBackButton={fromVault}
          onBack={() => navigate('/vault')}
        />
      }
    >
      <div className="audit-panel space-y-4">
        <p className="text-[13px] text-gray-600">
          O endereço IP de origem e o horário de cada ação são registrados e
          exibidos na tabela abaixo (horário de Brasília).
        </p>

        <EzCardItem flat className="p-4">
          {agentsQuery.isError && (
            <EzAlert
              variant="error"
              className="mb-3"
              action={
                <EzButton
                  type="button"
                  variant="secondary"
                  size="small"
                  loading={agentsQuery.isFetching}
                  onClick={() => void agentsQuery.refetch()}
                >
                  Recarregar atendentes
                </EzButton>
              }
            >
              Não foi possível carregar os atendentes.
            </EzAlert>
          )}
          <form onSubmit={handleSubmit} aria-label="Filtros da auditoria">
            <div className="audit-filters grid gap-4">
              <EzDateInput
                label="Data (de)"
                value={draft.from}
                onChange={(e) => setField('from')(e.target.value)}
              />
              <EzDateInput
                label="Data (até)"
                ref={endDate}
                hasError={inverted}
                message={
                  inverted
                    ? 'A data final deve ser igual ou posterior à inicial.'
                    : undefined
                }
                value={draft.to}
                onChange={(e) => setField('to')(e.target.value)}
              />
              <EzComboBox
                label="Atendente"
                searchPlaceholder="Buscar atendente"
                disabled={agentsQuery.isError}
                value={draft.actorId}
                onChange={(e) => setField('actorId')(e.target.value)}
              >
                <option value="">Todos os atendentes</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </EzComboBox>
              <EzComboBox
                label="Ação"
                value={draft.action}
                onChange={(e) => setField('action')(e.target.value)}
              >
                <option value="">Todas as ações</option>
                {ACTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </EzComboBox>
              <EzTextInput
                id="vault-audit-query"
                label="Buscar (cofre, pasta ou senha)"
                placeholder="Buscar por nome"
                leftIcon={<Search size={16} aria-hidden="true" />}
                value={draft.query}
                onChange={(e) => setField('query')(e.target.value)}
                className="audit-search"
              />
              <div className="audit-actions flex flex-wrap items-end gap-2">
                <EzButton type="submit" label="Exibir" />
                <EzButton
                  type="button"
                  variant="secondary"
                  label="Limpar filtros"
                  onClick={handleClear}
                />
              </div>
            </div>
          </form>
        </EzCardItem>

        {!applied && (
          <EzEmptyCard title="Defina os filtros e clique em Exibir para consultar a auditoria." />
        )}

        {applied && (
          <AuditResults
            page={page}
            applied={applied}
            agentName={agentName}
            setPage={setPage}
          />
        )}
      </div>
    </EzPageLayout>
  );
}

function auditFilters(applied: DraftFilters, page: number): VaultAuditFilters {
  return {
    from: applied.from ? brasiliaDayStartIso(applied.from) : undefined,
    to: applied.to ? brasiliaDayEndIso(applied.to) : undefined,
    actorId: applied.actorId || undefined,
    action: applied.action ? (applied.action as CredentialAction) : undefined,
    query: applied.query || undefined,
    page,
    limit: PAGE_SIZE,
  };
}

function AuditResults({
  page,
  applied,
  agentName,
  setPage,
}: {
  page: number;
  applied: DraftFilters;
  agentName: (id: string) => string;
  setPage: (page: number) => void;
}) {
  const auditQuery = useVaultAudit(auditFilters(applied, page), true);
  const logs = auditQuery.data?.data ?? [];
  const meta = auditQuery.data?.meta;
  const forbidden =
    axios.isAxiosError(auditQuery.error) &&
    auditQuery.error.response?.status === 403;

  return (
    <>
      {auditQuery.isLoading && (
        <div className="flex justify-center p-8">
          <EzSpinner label="Carregando auditoria..." />
        </div>
      )}

      {auditQuery.isError && (
        <EzErrorCard
          variant="error"
          title={
            forbidden
              ? 'Sem permissão para consultar a auditoria.'
              : 'Erro ao carregar a auditoria do cofre.'
          }
          onRetry={forbidden ? undefined : () => void auditQuery.refetch()}
        />
      )}

      {!auditQuery.isLoading && !auditQuery.isError && (
        <EzCardItem flat className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2 text-[13px] text-gray-600">
            {/* Durante a transição a tabela ainda mostra a consulta anterior: o rótulo e o total só
                aparecem quando descrevem os dados exibidos. */}
            {auditQuery.isPlaceholderData ? (
              <span role="status">Atualizando resultados...</span>
            ) : (
              <>
                <span>
                  Filtros aplicados: {describeFilters(applied, agentName)}
                </span>
                {meta && (
                  <span>
                    {meta.total === 1
                      ? '1 registro'
                      : `${meta.total} registros`}
                  </span>
                )}
              </>
            )}
          </div>
          <div
            aria-busy={auditQuery.isPlaceholderData || undefined}
            className={
              auditQuery.isPlaceholderData
                ? 'opacity-60 transition-opacity'
                : 'transition-opacity'
            }
          >
            {!logs.length ? (
              <EzEmptyCard title="Nenhum registro de auditoria encontrado para os filtros selecionados." />
            ) : (
              <AuditTable logs={logs} />
            )}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="audit-pagination flex justify-end border-t border-gray-100 px-4 py-3">
              <EzPagination
                currentPage={meta.page}
                totalPages={meta.totalPages}
                totalItems={meta.total}
                pageSize={meta.limit}
                onChange={setPage}
              />
            </div>
          )}
        </EzCardItem>
      )}
    </>
  );
}

const columns: { label: string; read: (log: VaultAuditLogEntry) => string }[] =
  [
    { label: 'Data/Hora', read: (log) => formatDateTime(log.createdAt) },
    { label: 'Atendente', read: (log) => log.actorName },
    { label: 'Ação', read: (log) => actionLabel(log.action) },
    { label: 'Cofre / Pasta / Senha', read: (log) => log.targetName },
    { label: 'IP', read: (log) => log.ipAddress ?? '—' },
  ];

function AuditTable({ logs }: { logs: VaultAuditLogEntry[] }) {
  // O cartão em volta já tem borda e cantos: o wrapper entra sem os dele (#696).
  return (
    <EzGridWrapper
      tableLabel="Registros da auditoria do cofre"
      className="rounded-none border-0 text-[14px]"
      tableClassName="audit-table table-fixed sm:min-w-0"
    >
      <thead className="bg-gray-90/60 text-gray-700">
        <tr>
          {columns.map((column) => (
            <th
              key={column.label}
              scope="col"
              className="px-4 py-2 font-medium"
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {logs.map((log) => (
          <tr key={log.id} className="hover:bg-gray-90/40">
            {columns.map((column) => (
              <td key={column.label} className="px-4 py-3 text-gray-700">
                <span aria-hidden="true" className="audit-field">
                  {column.label}
                </span>
                {column.read(log)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </EzGridWrapper>
  );
}
