import { Ticket } from '../../hooks/useTickets';
import { EzButton } from '../ds';

// #635: painéis da TicketDetailPage que não leem estado da página, só a aba ativa
// (e o prazo do chamado, na Categoria). A condição de exibição (agente e seção
// habilitada na mesa) fica na página, junto das outras abas, para a ordem do DOM
// não mudar; aqui fica só o conteúdo de cada painel, copiado sem alteração.

export function TicketDetailCategoryPanel({
  ticket,
  activeTab,
}: {
  ticket: Ticket;
  activeTab: string;
}) {
  return (
    <div
      className={activeTab === 'categoria' ? 'space-y-4' : 'hidden'}
      data-testid="tab-panel-categoria"
    >
      <h3 className="text-[16px] font-semibold text-gray-900 border-b border-gray-100 pb-3">
        Categoria
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
        <div>
          <span className="text-[12px] font-medium text-gray-500 uppercase tracking-wider block">
            Tipo de Atendimento
          </span>
          <span className="text-[14px] text-gray-900 mt-1 block font-medium">
            Remoto
          </span>
        </div>
        <div>
          <span className="text-[12px] font-medium text-gray-500 uppercase tracking-wider block">
            Previsão de Entrega
          </span>
          <span className="text-[14px] text-gray-900 mt-1 block">
            {ticket.resolveDeadline
              ? new Date(ticket.resolveDeadline).toLocaleDateString('pt-BR')
              : 'Sem dados'}
          </span>
        </div>
        <div>
          <span className="text-[12px] font-medium text-gray-500 uppercase tracking-wider block">
            Estimativa
          </span>
          <span className="text-[14px] text-gray-900 mt-1 block text-gray-500">
            Sem dados
          </span>
        </div>
      </div>
    </div>
  );
}

export function TicketDetailServiceTypePanel({
  activeTab,
}: {
  activeTab: string;
}) {
  return (
    <div
      className={activeTab === 'tipo_atendimento' ? 'space-y-4' : 'hidden'}
      data-testid="tab-panel-tipo-atendimento"
    >
      <h3 className="text-[16px] font-semibold text-gray-900 border-b border-gray-100 pb-3">
        Tipo de Atendimento
      </h3>
      <div className="p-4 rounded-control bg-gray-80 border border-gray-200">
        <span className="text-[14px] text-gray-900 font-medium">
          Atendimento Remoto
        </span>
        <p className="text-[13px] text-gray-500 mt-1">
          Chamado executado remotamente através do portal de Helpdesk DM
          Tecnologia.
        </p>
      </div>
    </div>
  );
}

export function TicketDetailAppointmentsPanel({
  activeTab,
}: {
  activeTab: string;
}) {
  return (
    <div
      className={activeTab === 'compromissos' ? 'space-y-4' : 'hidden'}
      data-testid="tab-panel-compromissos"
    >
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <h3 className="text-[16px] font-semibold text-gray-900">
          Compromissos
        </h3>
        <EzButton type="button" size="small" label="+ Compromisso" />
      </div>
      <div className="p-8 text-center bg-gray-80/50 rounded-control border border-dashed border-gray-200 text-gray-500 text-[13px]">
        Nenhum compromisso agendado para este chamado.
      </div>
    </div>
  );
}

export function TicketDetailValuationPanel({
  activeTab,
}: {
  activeTab: string;
}) {
  return (
    <div
      className={activeTab === 'valorizacao' ? 'space-y-6' : 'hidden'}
      data-testid="tab-panel-valorizacao"
    >
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <h3 className="text-[16px] font-semibold text-gray-900">Valorização</h3>
        <EzButton type="button" size="small" label="+ Valor extra" />
      </div>
      <div className="space-y-2">
        <h4 className="text-[14px] font-medium text-gray-700">
          Valores extras
        </h4>
        <div className="p-6 text-center bg-gray-80/50 rounded-control border border-dashed border-gray-200 text-gray-500 text-[13px]">
          Nenhum valor extra cadastrado.
        </div>
      </div>
    </div>
  );
}

export function TicketDetailSignaturePanel({
  activeTab,
}: {
  activeTab: string;
}) {
  return (
    <div
      className={activeTab === 'assinatura' ? 'space-y-4' : 'hidden'}
      data-testid="tab-panel-assinatura"
    >
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <h3 className="text-[16px] font-semibold text-gray-900">
          Assinatura eletrônica
        </h3>
        <EzButton type="button" size="small" label="+ Assinatura" />
      </div>
      <div className="p-8 text-center bg-gray-80/50 rounded-control border border-dashed border-gray-200 text-gray-500 text-[13px]">
        Nenhuma assinatura cadastrada.
      </div>
    </div>
  );
}

export function TicketDetailGithubPanel({ activeTab }: { activeTab: string }) {
  return (
    <div
      className={activeTab === 'github' ? 'space-y-4' : 'hidden'}
      data-testid="tab-panel-github"
    >
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <h3 className="text-[16px] font-semibold text-gray-900">
          Integrações GitHub
        </h3>
        <div className="flex items-center gap-2">
          <EzButton
            type="button"
            variant="secondary"
            size="small"
            label="+ Criar issue"
          />
          <EzButton
            type="button"
            variant="secondary"
            size="small"
            label="+ Associar issue"
          />
        </div>
      </div>
      <div className="p-8 text-center bg-gray-80/50 rounded-control border border-dashed border-gray-200 text-gray-500 text-[13px]">
        Não há dados vinculados do GitHub.
      </div>
    </div>
  );
}

export function TicketDetailHistoryPanel({ activeTab }: { activeTab: string }) {
  return (
    <div
      className={activeTab === 'historico' ? 'space-y-4' : 'hidden'}
      data-testid="tab-panel-historico"
    >
      <div className="text-[16px] font-semibold text-gray-900 border-b border-gray-100 pb-3">
        Histórico de Alterações
      </div>
      <p className="text-[13px] text-gray-500">
        Consulte a aba "Informações gerais" para a trilha completa de auditoria
        do chamado.
      </p>
    </div>
  );
}
