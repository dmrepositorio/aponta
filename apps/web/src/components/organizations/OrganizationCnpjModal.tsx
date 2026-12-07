import { EzAlert, EzButton, EzModal, EzTextInput } from '../ds';
import type { useOrganizationCnpjModal } from './useOrganizationCnpjModal';

/** Modal: Cadastrar Parceiro por CNPJ (Sankhya / Receita Federal parity) */
export function OrganizationCnpjModal({
  isCnpjModalOpen,
  setIsCnpjModalOpen,
  cnpjModalInput,
  setCnpjModalInput,
  cnpjModalError,
  setCnpjModalError,
  isLookingUpCnpjModal,
  handleCnpjModalSubmit,
}: ReturnType<typeof useOrganizationCnpjModal>) {
  return (
    <EzModal
      isOpen={isCnpjModalOpen}
      onClose={() => {
        setIsCnpjModalOpen(false);
        setCnpjModalError(null);
      }}
      title="Cadastrar Parceiro por CNPJ"
      maxWidth="md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <EzButton
            variant="secondary"
            size="small"
            onClick={() => setIsCnpjModalOpen(false)}
          >
            Cancelar
          </EzButton>
          <EzButton
            variant="primary"
            size="small"
            disabled={isLookingUpCnpjModal || !cnpjModalInput.trim()}
            onClick={handleCnpjModalSubmit}
          >
            {isLookingUpCnpjModal
              ? 'Consultando…'
              : 'Consultar e Abrir Cadastro'}
          </EzButton>
        </div>
      }
    >
      <div className="space-y-3 p-1">
        <p className="text-xs text-gray-600">
          Informe o CNPJ da empresa. Os dados cadastrais (Razão Social, Nome
          Fantasia, Endereço) serão consultados automaticamente na Receita
          Federal para pré-preenchimento do formulário.
        </p>
        <div className="space-y-1">
          <label
            htmlFor="cnpj-modal-input"
            className="text-xs font-medium text-gray-700"
          >
            CNPJ
          </label>
          <EzTextInput
            id="cnpj-modal-input"
            placeholder="00.000.000/0000-00"
            value={cnpjModalInput}
            onChange={(e) => setCnpjModalInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCnpjModalSubmit();
            }}
            autoFocus
          />
        </div>
        {cnpjModalError && (
          <EzAlert variant="error" onClose={() => setCnpjModalError(null)}>
            {cnpjModalError}
          </EzAlert>
        )}
      </div>
    </EzModal>
  );
}
