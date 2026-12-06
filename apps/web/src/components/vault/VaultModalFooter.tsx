// Rodapé Cancelar/Salvar dos modais do cofre (issue 664; era o `ModalFooter` da página).
import { EzButton } from '../ds';

export function VaultModalFooter({
  formId,
  saving,
  onClose,
}: {
  formId: string;
  saving: boolean;
  onClose: () => void;
}) {
  return (
    <>
      <EzButton
        type="button"
        variant="secondary"
        label="Cancelar"
        disabled={saving}
        onClick={onClose}
      />
      <EzButton
        type="submit"
        form={formId}
        variant="primary"
        label={saving ? 'Salvando…' : 'Salvar'}
        disabled={saving}
        aria-busy={saving}
      />
    </>
  );
}
