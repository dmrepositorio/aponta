// Aviso de rascunho recuperado, com o "Descartar rascunho" (issue 674).
import { CheckCircle2 } from 'lucide-react';

export function TicketWorklogFormDraftAlert({
  handleClearDraft,
}: {
  handleClearDraft: () => void;
}) {
  return (
    <div
      data-testid="worklog-draft-alert"
      className="flex items-center justify-between bg-brand-50 border border-brand-200 text-brand-900 px-3.5 py-2 rounded-[6px] text-[12px]"
    >
      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-brand-600 shrink-0" />
        <span>
          Rascunho recuperado. Suas alterações são salvas automaticamente mesmo
          se a janela for fechada.
        </span>
      </div>
      <button
        type="button"
        data-testid="worklog-clear-draft-btn"
        onClick={handleClearDraft}
        className="text-brand-700 hover:text-red-600 hover:underline font-semibold text-[11px] cursor-pointer shrink-0 ml-2"
      >
        Descartar rascunho
      </button>
    </div>
  );
}
