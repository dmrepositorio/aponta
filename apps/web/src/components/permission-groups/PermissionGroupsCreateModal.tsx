import { useState } from 'react';
import { EzButton, EzModal, EzTextArea, EzTextInput } from '../ds';
import { useCreatePermissionGroup } from '../../hooks/usePermissionGroups';

// Modal "Novo grupo de permissões". O nome, a descrição e a mutação de criação são só dele;
// a página decide quando ele aparece (issue 651, divisão da PermissionGroupsPage).
export function PermissionGroupsCreateModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const createMutation = useCreatePermissionGroup();

  const handleSubmit = () => {
    if (!name.trim()) return;
    createMutation.mutate(
      { name: name.trim(), description: description.trim() || undefined },
      { onSuccess: onClose },
    );
  };

  return (
    <EzModal isOpen onClose={onClose} title="Novo grupo de permissões">
      <div className="space-y-4">
        <EzTextInput
          id="pg-name"
          label="Nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <EzTextArea
          id="pg-description"
          label="Descrição"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <EzButton variant="tertiary" onClick={onClose}>
            Cancelar
          </EzButton>
          <EzButton onClick={handleSubmit} disabled={createMutation.isPending}>
            Criar
          </EzButton>
        </div>
      </div>
    </EzModal>
  );
}
