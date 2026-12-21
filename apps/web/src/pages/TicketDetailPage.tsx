import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { isAxiosError } from 'axios';
import { ArrowLeft, PlayCircle, Square } from 'lucide-react';
import { CommentForm } from '../components/tickets/CommentForm';
import { TicketComments } from '../components/tickets/TicketComments';
import { TicketDetail } from '../components/tickets/TicketDetail';
import { TicketAttachments } from '../components/tickets/TicketAttachments';
import { TicketCsat } from '../components/tickets/TicketCsat';
import {
  formatTimerSeconds,
  TicketWorklogs,
} from '../components/tickets/TicketWorklogs';
import {
  TicketDetailCategoryPanel,
  TicketDetailServiceTypePanel,
  TicketDetailAppointmentsPanel,
  TicketDetailValuationPanel,
  TicketDetailSignaturePanel,
  TicketDetailGithubPanel,
  TicketDetailHistoryPanel,
} from '../components/ticket-detail/TicketDetailStaticPanels';
import { useActivityTimer } from '../hooks/useActivityTimer';
import { useEscapeLayer } from '../hooks/useEscapeLayer';
import { useTicket } from '../hooks/useTicket';
import { Ticket } from '../hooks/useTickets';
import { useAuthStore } from '../stores/authStore';
import { useEffectivePermissions } from '../hooks/usePermissions';
import { api } from '../lib/api';
import {
  EzAlert,
  EzButton,
  EzDialog,
  EzSpinner,
  EzTabs,
  EzTabItem,
} from '../components/ds';

function isTicketSectionEnabled(ticket: Ticket, key: string): boolean {
  const sections = ticket.serviceDesk?.ticketSections;
  if (!sections || sections.length === 0) return true;
  return sections.some((section) => section.key === key && section.enabled);
}

export function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // GH-444 NEW-04: a criação pode concluir o chamado e falhar no pai/anexos; a tela de criação
  // navega para cá com a lista do que falhou.
  const location = useLocation();
  // DET-19: o Voltar e o Esc voltam à origem (lista com busca e filtros) quando houve navegação
  // interna; no acesso direto (primeira entrada do histórico, key 'default') caem em '/'.
  const hasInternalHistory = location.key !== 'default';
  const goBack = () => (hasInternalHistory ? navigate(-1) : navigate('/'));
  useEscapeLayer(goBack, true, 'page');
  const [searchParams] = useSearchParams();
  const createWarnings = (
    location.state as { createWarnings?: string[] } | null
  )?.createWarnings;
  const [warningsDismissed, setWarningsDismissed] = useState(false);
  const {
    data: ticket,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useTicket(id);
  const user = useAuthStore((state) => state.user);

  const initialTab = searchParams.get('tab') || 'geral';
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [isWorklogModalOpen, setIsWorklogModalOpen] = useState<boolean>(false);
  const activityTimer = useActivityTimer(id || '');
  const [timerError, setTimerError] = useState('');
  // DMTE-560: excluir ticket só aparece para quem tem DELETE_TICKETS no grupo (sem bypass de ADMIN).
  const canDeleteTickets =
    useEffectivePermissions().data?.canDeleteTickets === true;
  const queryClient = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const closeDelete = () => {
    if (deleting) return;
    setDeleteOpen(false);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/tickets/${id}`);
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
      navigate('/tickets');
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })
        .response?.data?.message;
      setDeleteError(
        message ?? 'Não foi possível excluir o ticket. Tente de novo.',
      );
      setDeleting(false);
    }
  };

  // TiFlux parity: the browser tab shows "#<protocolo> - <título>" while a
  // ticket is open, so an agent working several tickets in separate tabs
  // can tell them apart at a glance. Restored on unmount so navigating back
  // to a list page (same-tab) doesn't leave a stale ticket title behind.
  useEffect(() => {
    if (!ticket) return;
    const previousTitle = document.title;
    document.title = `#${ticket.protocol} - ${ticket.title}`;
    return () => {
      document.title = previousTitle;
    };
  }, [ticket?.protocol, ticket?.title]);

  if (isLoading) {
    return (
      <div role="status">
        <EzSpinner label="Carregando chamado…" />
      </div>
    );
  }

  // The API returns 404 both for unknown ids and for tickets a CLIENT does
  // not own, so the error copy covers both cases without distinguishing them
  // (404 e 403 não podem ser diferenciados: evita enumeração de ids). GH-448 DET-15: só a falha
  // de rede (sem resposta do servidor) ganha mensagem própria.
  if (isError || !ticket) {
    const isNetworkError = isAxiosError(error) && !error.response;
    return (
      <div className="space-y-4">
        <EzAlert variant="error">
          {isNetworkError
            ? 'Não foi possível carregar o chamado por falha de conexão. Verifique sua conexão e tente novamente.'
            : 'Falha ao carregar o chamado. Ele pode não existir ou você pode não ter acesso a ele.'}
        </EzAlert>
        <div className="flex flex-wrap items-center gap-3">
          <EzButton
            type="button"
            label="Tentar novamente"
            loading={isFetching}
            onClick={() => void refetch()}
          />
          <Link
            to="/tickets"
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar para Tickets
          </Link>
        </div>
      </div>
    );
  }

  const isClient = user?.role === 'CLIENT';
  const sectionOn = (key: string) => isTicketSectionEnabled(ticket, key);

  const tabs: EzTabItem[] = (
    isClient
      ? [
          { id: 'geral', label: 'Informações gerais', section: 'GENERAL_INFO' },
          { id: 'comunicacao', label: 'Comunicação', section: 'COMMUNICATION' },
        ]
      : [
          { id: 'geral', label: 'Informações gerais', section: 'GENERAL_INFO' },
          { id: 'categoria', label: 'Categoria', section: 'CATEGORY' },
          {
            id: 'tipo_atendimento',
            label: 'Tipo de Atendimento',
            section: 'SERVICE_TYPE',
          },
          { id: 'apontamentos', label: 'Apontamentos', section: 'WORKLOGS' },
          { id: 'comunicacao', label: 'Comunicação', section: 'COMMUNICATION' },
          {
            id: 'compromissos',
            label: 'Compromissos',
            section: 'APPOINTMENTS',
          },
          { id: 'valorizacao', label: 'Valorização', section: 'VALUATION' },
          {
            id: 'assinatura',
            label: 'Assinatura eletrônica',
            section: 'E_SIGNATURE',
          },
          { id: 'github', label: 'GitHub', section: 'GITHUB' },
          { id: 'historico', label: 'Histórico', section: 'HISTORY' },
        ]
  ).filter((tab) => sectionOn(tab.section));

  return (
    <div className="space-y-4">
      {timerError && <EzAlert variant="warning">{timerError}</EzAlert>}
      {createWarnings && createWarnings.length > 0 && !warningsDismissed && (
        <EzAlert
          variant="warning"
          title="Chamado criado, mas com pendências"
          onClose={() => setWarningsDismissed(true)}
        >
          <ul className="list-disc pl-5">
            {createWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </EzAlert>
      )}
      <Link
        to="/"
        onClick={(event) => {
          if (!hasInternalHistory) return;
          event.preventDefault();
          navigate(-1);
        }}
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>

      <div className="bg-surface rounded-control border border-gray-200 overflow-hidden shadow-xs">
        {/* Card Header com as ações (cronômetro, apontar, excluir). Protocolo e título ficam só no h1 de TicketDetail (GH-446 DET-10). */}
        <div className="flex flex-wrap items-center justify-end gap-3 px-6 py-4 border-b border-gray-200 bg-surface">
          <div className="flex items-center gap-2">
            {!isClient && (
              <div
                className="flex items-center gap-2"
                data-testid="ticket-header-timer"
              >
                {activityTimer.timerActive && (
                  <span
                    className="font-mono text-[13px] font-semibold text-gray-700"
                    data-testid="ticket-header-timer-display"
                  >
                    {formatTimerSeconds(activityTimer.timerSeconds)}
                  </span>
                )}
                {!activityTimer.timerActive ? (
                  <button
                    type="button"
                    data-testid="ticket-header-play-btn"
                    onClick={() => {
                      setTimerError('');
                      void activityTimer
                        .handleStartTimer()
                        .catch((error: Error) => {
                          setTimerError(error.message);
                          setActiveTab('apontamentos');
                          setIsWorklogModalOpen(true);
                        });
                    }}
                    title="Inicia um pré-apontamento: o horário de início fica salvo e o fim é preenchido ao parar"
                    aria-label="Iniciar apontamento"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-control text-sm font-medium text-brand-600 hover:bg-brand-50 border border-transparent hover:border-brand-200 cursor-pointer"
                  >
                    <PlayCircle className="w-6 h-6" aria-hidden="true" />
                    Iniciar apontamento
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="ticket-header-stop-btn"
                    onClick={activityTimer.handleStopTimer}
                    title="Parar pré-apontamento"
                    aria-label="Parar pré-apontamento"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-control text-sm font-medium text-red-600 hover:bg-red-100 border border-transparent hover:border-red-200 cursor-pointer"
                  >
                    <Square
                      className="w-4 h-4 fill-current"
                      aria-hidden="true"
                    />
                    Parar
                  </button>
                )}
              </div>
            )}
            {canDeleteTickets && (
              <EzButton
                type="button"
                variant="secondary"
                size="small"
                label="Excluir ticket"
                onClick={() => setDeleteOpen(true)}
              />
            )}
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="px-6 border-b border-gray-200 bg-surface">
          <EzTabs
            tabs={tabs}
            activeTab={activeTab}
            onChange={(tabId) => setActiveTab(String(tabId))}
          />
        </div>

        {/* Tab Panels */}
        <div className="p-6">
          {/* Tab: Informações gerais */}
          <div
            className={activeTab === 'geral' ? 'space-y-6' : 'hidden'}
            data-testid="tab-panel-geral"
          >
            <TicketDetail ticket={ticket} />
            {ticket.serviceDesk?.evaluationEnabled !== false && (
              <TicketCsat ticket={ticket} />
            )}
            <TicketAttachments ticketId={ticket.id} />
          </div>

          {/* Tab: Categoria */}
          {!isClient && sectionOn('CATEGORY') && (
            <TicketDetailCategoryPanel ticket={ticket} activeTab={activeTab} />
          )}

          {/* Tab: Tipo de Atendimento */}
          {!isClient && sectionOn('SERVICE_TYPE') && (
            <TicketDetailServiceTypePanel activeTab={activeTab} />
          )}

          {/* Tab: Apontamentos (Worklog) */}
          {!isClient && sectionOn('WORKLOGS') && (
            <div
              className={activeTab === 'apontamentos' ? 'block' : 'hidden'}
              data-testid="tab-panel-apontamentos"
            >
              <TicketWorklogs
                ticketId={ticket.id}
                isModalOpen={isWorklogModalOpen}
                onModalOpenChange={setIsWorklogModalOpen}
                timer={activityTimer}
                nextStages={ticket.nextStages}
              />
            </div>
          )}

          {/* Tab: Comunicação */}
          {sectionOn('COMMUNICATION') && (
            <div
              className={activeTab === 'comunicacao' ? 'space-y-6' : 'hidden'}
              data-testid="tab-panel-comunicacao"
            >
              <div className="space-y-4">
                <h3 className="text-[15px] font-semibold text-gray-900">
                  Enviar resposta para o cliente
                </h3>
                <CommentForm key={ticket.id} ticketId={ticket.id} />
              </div>
              <div className="space-y-4 pt-4 border-t border-gray-100">
                <h3 className="text-[15px] font-semibold text-gray-900">
                  Comunicados enviados e recebidos
                </h3>
                <TicketComments ticketId={ticket.id} />
              </div>
            </div>
          )}

          {/* Tab: Compromissos */}
          {!isClient && sectionOn('APPOINTMENTS') && (
            <TicketDetailAppointmentsPanel activeTab={activeTab} />
          )}

          {/* Tab: Valorização */}
          {!isClient && sectionOn('VALUATION') && (
            <TicketDetailValuationPanel activeTab={activeTab} />
          )}

          {/* Tab: Assinatura eletrônica */}
          {!isClient && sectionOn('E_SIGNATURE') && (
            <TicketDetailSignaturePanel activeTab={activeTab} />
          )}

          {/* Tab: GitHub */}
          {!isClient && sectionOn('GITHUB') && (
            <TicketDetailGithubPanel activeTab={activeTab} />
          )}

          {/* Tab: Histórico */}
          {!isClient && sectionOn('HISTORY') && (
            <TicketDetailHistoryPanel activeTab={activeTab} />
          )}
        </div>
      </div>
      <EzDialog
        open={deleteOpen}
        variant="danger"
        title="Excluir ticket"
        message="Esta ação não pode ser desfeita. Comentários, histórico, checklist e anexos do ticket também serão apagados."
        confirmDisabled={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={closeDelete}
      >
        <p className="mt-3 font-medium text-gray-900">
          #{ticket.protocol} - {ticket.title}
        </p>
        <div aria-live="polite">
          {deleteError && (
            <EzAlert variant="error" role="alert" className="mt-3">
              {deleteError}
            </EzAlert>
          )}
        </div>
      </EzDialog>
    </div>
  );
}

export default TicketDetailPage;
