import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { isAxiosError, type AxiosError } from 'axios';
import { ArrowLeft } from 'lucide-react';
import { CommentForm } from '../components/tickets/CommentForm';
import { TicketComments } from '../components/tickets/TicketComments';
import { TicketDetail } from '../components/tickets/TicketDetail';
import { TicketAttachments } from '../components/tickets/TicketAttachments';
import { TicketCsat } from '../components/tickets/TicketCsat';
import { TicketWorklogs } from '../components/tickets/TicketWorklogs';
import {
  TicketDetailCategoryPanel,
  TicketDetailServiceTypePanel,
} from '../components/ticket-detail/TicketDetailStaticPanels';
import { TicketAcceptance } from '../components/ticket-detail/TicketAcceptance';
import { useFeatureFlag } from '../hooks/useFeatureFlag';
import { TicketHeader } from '../components/ticket-detail/TicketHeader';
import { TicketAppointments } from '../components/ticket-detail/TicketAppointments';
import { TicketValuation } from '../components/ticket-detail/TicketValuation';
import { TicketGithub } from '../components/ticket-detail/TicketGithub';
import { TicketHistory } from '../components/ticket-detail/TicketHistory';
import { TechnicalEstimatePanel } from '../components/ticket-detail/TechnicalEstimatePanel';
import { useTechnicalEstimate } from '../hooks/useTechnicalEstimate';
import { useActivityTimer } from '../hooks/useActivityTimer';
import { useEscapeLayer } from '../hooks/useEscapeLayer';
import { useTicket } from '../hooks/useTicket';
import { Ticket } from '../hooks/useTickets';
import { useAuthStore } from '../stores/authStore';
import {
  useEffectivePermissions,
  useHasPermission,
} from '../hooks/usePermissions';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { api } from '../lib/api';
import {
  EzAlert,
  EzButton,
  EzDialog,
  EzSpinner,
  EzSelect,
  EzTabs,
  EzTabItem,
} from '../components/ds';

function isTicketSectionEnabled(ticket: Ticket, key: string): boolean {
  const sections = ticket.serviceDesk?.ticketSections;
  if (!sections || sections.length === 0) return true;
  return sections.some((section) => section.key === key && section.enabled);
}

export function TicketDetailPage() {
  const mobile = useMediaQuery('(max-width: 639px)');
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
  const [selectedTab, setActiveTab] = useState<string>(initialTab);
  const [isWorklogModalOpen, setIsWorklogModalOpen] = useState<boolean>(false);
  const isClient =
    !user || user.role === 'CLIENT' || user.role === 'CLIENT_MASTER';
  const canViewSchedule = useHasPermission('VIEW_ALL_SCHEDULES');
  const canSchedule = useHasPermission('CREATE_TICKET_SCHEDULING');
  const githubOn = useFeatureFlag('github-chamado');
  const mayLinkGithub = useHasPermission('MANAGE_JIRA_GITHUB_ISSUES');
  const acceptanceOn = useFeatureFlag('aceite-atendimento');
  const mayRequest = useHasPermission('EDIT_TICKETS');
  const canLog = useHasPermission('CREATE_EDIT_WORKLOGS');
  const showTimer =
    !isClient &&
    canLog &&
    !!ticket &&
    isTicketSectionEnabled(ticket, 'WORKLOGS');
  const activityTimer = useActivityTimer(showTimer ? ticket.id : '');
  const technical = useTechnicalEstimate(showTimer ? ticket.id : '', () =>
    setActiveTab('apontamentos'),
  );
  const [timerError, setTimerError] = useState('');
  // DMTE-560: excluir ticket só aparece para quem tem DELETE_TICKETS no grupo (sem bypass de ADMIN).
  const permissions = useEffectivePermissions().data;
  const canDeleteTickets = permissions?.canDeleteTickets === true;
  const canViewValuation = canLog && permissions?.canViewTicketValues === true;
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
      const message = (error as AxiosError<{ message?: string }>).response?.data
        ?.message;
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

  const sectionOn = (key: string) => isTicketSectionEnabled(ticket, key);

  const showGithub =
    githubOn &&
    mayLinkGithub &&
    ticket.serviceDesk?.ticketSections?.some(
      (section) => section.key === 'GITHUB' && section.enabled,
    );
  const accepts =
    acceptanceOn &&
    ticket.serviceDesk?.ticketSections?.some(
      (section) => section.key === 'E_SIGNATURE' && section.enabled,
    );
  const acceptance =
    user &&
    accepts &&
    (isClient ? ticket.requesterId === user.sub : mayRequest) ? (
      <TicketAcceptance
        key={JSON.stringify([
          ticket.id,
          ticket.requesterId,
          user.sub,
          isClient,
        ])}
        ticket={ticket}
        portal={isClient}
        userId={user.sub}
      />
    ) : null;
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
  ).filter(
    (tab) =>
      sectionOn(tab.section) &&
      (tab.section !== 'GITHUB' || showGithub) &&
      (tab.section !== 'E_SIGNATURE' || !!acceptance) &&
      (tab.section !== 'APPOINTMENTS' || canViewSchedule || canSchedule) &&
      (tab.section !== 'VALUATION' || canViewValuation) &&
      (tab.section !== 'WORKLOGS' || showTimer),
  );
  const activeTab = tabs.some((tab) => tab.id === selectedTab)
    ? selectedTab
    : String(tabs[0]?.id ?? '');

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

      <div className="bg-white rounded-control border border-gray-200 overflow-hidden shadow-xs">
        <TicketHeader
          key={ticket.id}
          ticket={ticket}
          timer={showTimer ? technical.guardTimer(activityTimer) : undefined}
          onDelete={canDeleteTickets ? () => setDeleteOpen(true) : undefined}
          onTimerError={setTimerError}
          onChooseContract={() => {
            setActiveTab('apontamentos');
            setIsWorklogModalOpen(true);
          }}
        />
        {isClient && acceptance}
        {/* Tabs Bar */}
        <div className="px-3 sm:px-6 border-b border-gray-200 bg-white">
          {mobile &&
          (tabs.length > 3 ||
            tabs.some(
              (tab) =>
                !['geral', 'apontamentos', 'github', 'comunicacao'].includes(
                  String(tab.id),
                ),
            )) ? (
            <EzSelect
              aria-label="Seção do chamado"
              className="my-2"
              variant="compact"
              value={activeTab}
              onChange={(event) => setActiveTab(event.target.value)}
            >
              {tabs.map((tab) => (
                <option key={tab.id} value={tab.id}>
                  {tab.label}
                </option>
              ))}
            </EzSelect>
          ) : tabs.length ? (
            <EzTabs
              className="max-sm:[&>button]:flex-1 max-sm:[&>button]:px-1 max-sm:[&>button]:text-xs max-sm:[&>button]:min-h-11 max-sm:[scrollbar-width:none]"
              tabs={
                mobile
                  ? tabs.map((tab) =>
                      tab.id === 'geral' ? { ...tab, label: 'Geral' } : tab,
                    )
                  : tabs
              }
              activeTab={activeTab}
              onChange={(tabId) => setActiveTab(String(tabId))}
            />
          ) : (
            <p className="py-4">Nenhuma seção disponível para este chamado.</p>
          )}
        </div>

        {/* Tab Panels */}
        <div
          className={activeTab === 'apontamentos' ? 'px-3 py-4 sm:p-6' : 'p-6'}
        >
          {/* Tab: Informações gerais */}
          {sectionOn('GENERAL_INFO') && (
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
          )}

          {/* Tab: Categoria */}
          {!isClient && sectionOn('CATEGORY') && (
            <TicketDetailCategoryPanel ticket={ticket} activeTab={activeTab} />
          )}

          {/* Tab: Tipo de Atendimento */}
          {!isClient && sectionOn('SERVICE_TYPE') && (
            <TicketDetailServiceTypePanel activeTab={activeTab} />
          )}

          {/* Tab: Apontamentos (Worklog) */}
          {showTimer && (
            <div
              className={activeTab === 'apontamentos' ? 'block' : 'hidden'}
              data-testid="tab-panel-apontamentos"
            >
              <TechnicalEstimatePanel key={ticket.id} controls={technical} />
              <TicketWorklogs
                ticketId={ticket.id}
                hoursInEstimate={technical.hoursInEstimate}
                isModalOpen={isWorklogModalOpen}
                onModalOpenChange={async (open) => {
                  if (!open || (await technical.allowFirstEntry()))
                    setIsWorklogModalOpen(open);
                }}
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
          {activeTab === 'compromissos' && (
            <TicketAppointments
              key={ticket.id}
              ticket={ticket}
              canView={canViewSchedule}
              canCreate={canSchedule}
            />
          )}

          {/* Tab: Valorização */}
          {activeTab === 'valorizacao' && (
            <TicketValuation ticketId={ticket.id} />
          )}

          {activeTab === 'assinatura' && acceptance}

          {/* Tab: GitHub */}
          {activeTab === 'github' && user && (
            <TicketGithub
              key={JSON.stringify([ticket.id, user.sub])}
              ticketId={ticket.id}
              userId={user.sub}
            />
          )}

          {/* Tab: Histórico */}
          {activeTab === 'historico' && <TicketHistory ticketId={ticket.id} />}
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
