import { useState, type FormEvent } from 'react';
import { EzAlert, EzButton, EzModal, EzTextArea, EzTextInput } from '../ds';
import { apiErrorMessage } from '../../hooks/useUsers';
import { useCreateTechnicalGroup } from '../../hooks/useTechnicalGroups';
import { ACTION_ERROR_FALLBACK } from './technicalGroupsCommon';

// Modal de criação de grupo, tirado da TechnicalGroupsPage sem mudar o texto (issue 643).
// O nome, a descrição e a mutação são só dele; a página só o monta e desmonta.
export function TechnicalGroupsCreateModal({
  onClose,
  onNotify,
}: {
  onClose: () => void;
  onNotify: (message: string) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const createMutation = useCreateTechnicalGroup();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setNameError('Informe o nome');
      return;
    }
    createMutation.mutate(
      { name: name.trim(), description: description.trim() || undefined },
      {
        onSuccess: () => {
          onNotify('Grupo criado');
          onClose();
        },
      },
    );
  };

  return (
    <EzModal isOpen onClose={onClose} title="Novo grupo de atendentes">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {createMutation.isError && (
          <EzAlert variant="error">
            {apiErrorMessage(createMutation.error, ACTION_ERROR_FALLBACK)}
          </EzAlert>
        )}
        <EzTextInput
          id="tg-name"
          label="Nome"
          required
          autoFocus
          value={name}
          hasError={!!nameError}
          message={nameError}
          onChange={(e) => {
            setName(e.target.value);
            setNameError(undefined);
          }}
        />
        <EzTextArea
          id="tg-description"
          label="Descrição"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <EzButton variant="tertiary" onClick={onClose}>
            Cancelar
          </EzButton>
          <EzButton type="submit" loading={createMutation.isPending}>
            Criar
          </EzButton>
        </div>
      </form>
    </EzModal>
  );
}
