// Aviso para leitor de tela, confirmação de sucesso e alerta de erro da lista (issue 664).
import { EzAlert } from '../ds';
import type { VaultSecretReveal } from './useVaultSecretReveal';

export function VaultFeedbackArea({
  announcement,
  feedback,
  showFeedback,
}: Pick<VaultSecretReveal, 'announcement' | 'feedback' | 'showFeedback'>) {
  return (
    <>
      <div role="status" aria-live="polite">
        {announcement && <span className="sr-only">{announcement}</span>}
        {feedback?.kind === 'success' && (
          <p className="border-b border-gray-100 bg-green-100 px-4 py-2 text-sm text-green-800">
            {feedback.text}
          </p>
        )}
      </div>
      {feedback?.kind === 'error' && (
        <EzAlert
          variant="error"
          className="m-3"
          onClose={() => showFeedback(null)}
        >
          {feedback.text}
        </EzAlert>
      )}
    </>
  );
}
