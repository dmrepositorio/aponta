import { Ticket } from '../../hooks/useTickets';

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
