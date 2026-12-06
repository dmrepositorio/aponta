// Modal de criar e renomear pasta (issue 664; era o `FolderModal` da página).
import { useState, type FormEvent } from 'react';
import { EzAlert, EzModal, EzTextInput } from '../ds';
import { VaultModalFooter } from './VaultModalFooter';

export function VaultFolderModal({
  initialName,
  saving,
  error,
  onSave,
  onClose,
}: {
  initialName: string;
  saving: boolean;
  error: string | null;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const title = initialName ? 'Editar pasta' : 'Nova pasta';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving || !name.trim()) return;
    onSave(name.trim());
  };

  return (
    <EzModal
      isOpen
      onClose={onClose}
      title={title}
      aria-label={title}
      maxWidth="md"
      trapFocus
      preventOutsideClose
      dirty={name !== initialName}
      footer={
        <VaultModalFooter
          formId="vault-folder-form"
          saving={saving}
          onClose={onClose}
        />
      }
    >
      <form
        id="vault-folder-form"
        onSubmit={handleSubmit}
        className="flex flex-col gap-4"
      >
        {error && <EzAlert variant="error">{error}</EzAlert>}
        <EzTextInput
          label="Nome da pasta"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          required
        />
      </form>
    </EzModal>
  );
}
