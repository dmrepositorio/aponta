import { EzButton, EzModal } from '../ds';

interface OrganizationDuplicateDocumentModalProps {
  duplicateDocument: string | null;
  setDuplicateDocument: (message: string | null) => void;
}

/** DMTE-559: CNPJ/CPF repetido bloqueia o cadastro e avisa em pop-up */
export function OrganizationDuplicateDocumentModal({
  duplicateDocument,
  setDuplicateDocument,
}: OrganizationDuplicateDocumentModalProps) {
  const duplicateTitle = `${duplicateDocument?.includes('CPF') ? 'CPF' : 'CNPJ'} já cadastrado`;

  return (
    <EzModal
      isOpen={duplicateDocument !== null}
      onClose={() => setDuplicateDocument(null)}
      title={duplicateTitle}
      aria-label={duplicateTitle}
      maxWidth="sm"
      trapFocus
      footer={
        <div className="flex justify-end">
          <EzButton
            variant="primary"
            size="small"
            autoFocus
            onClick={() => setDuplicateDocument(null)}
          >
            Entendi
          </EzButton>
        </div>
      }
    >
      <p className="p-1 text-sm text-gray-700">
        {duplicateDocument} Confira o número digitado ou use o cadastro
        existente.
      </p>
    </EzModal>
  );
}
