// Vazio da lista de chamados: "nenhum resultado" com filtro ativo, ou "nenhum chamado ainda" com o
// botão de abrir chamado (issue 649, divisão da TicketList sem mudar comportamento).
import { EzButton, EzEmptyCard } from '../ds';

export function TicketListEmptyState({
  hasFilters,
  onResetFilters,
  openInTab,
}: {
  hasFilters: boolean;
  onResetFilters?: () => void;
  openInTab: (path: string, title: string) => void;
}) {
  return hasFilters ? (
    <EzEmptyCard
      title="Nenhum chamado encontrado"
      description="Nenhum chamado corresponde aos filtros ativos."
      action={
        onResetFilters && (
          <EzButton
            variant="secondary"
            size="small"
            label="Redefinir filtros"
            onClick={onResetFilters}
          />
        )
      }
    />
  ) : (
    <EzEmptyCard
      title="Nenhum chamado ainda"
      description="Quando um chamado for aberto, ele aparece aqui."
      action={
        <EzButton
          variant="primary"
          size="small"
          label="Abrir chamado"
          onClick={() => openInTab('/tickets/new', 'Novo chamado')}
        />
      }
    />
  );
}
