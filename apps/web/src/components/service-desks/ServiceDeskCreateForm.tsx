// Formulário de criar mesa (Incluir e Duplicar) (issue 666).
import type { UseMutationResult } from '@tanstack/react-query';
import type {
  FieldErrors,
  UseFormHandleSubmit,
  UseFormRegister,
} from 'react-hook-form';
import { apiErrorMessage } from '../../hooks/useUsers';
import { EzAlert, EzButton, EzCardItem, EzTextArea, EzTextInput } from '../ds';
import type {
  ServiceDesk,
  ServiceDeskFormValues,
} from './serviceDesksPageCommon';

const CREATE_ERROR_FALLBACK = 'Falha ao criar a mesa. Tente novamente.';

export function ServiceDeskCreateForm({
  handleSubmit,
  createMutation,
  cloneSource,
  errors,
  nameConflict,
  register,
  setNameConflict,
}: {
  handleSubmit: UseFormHandleSubmit<ServiceDeskFormValues>;
  createMutation: UseMutationResult<ServiceDesk, Error, ServiceDeskFormValues>;
  cloneSource: string | null;
  errors: FieldErrors<ServiceDeskFormValues>;
  nameConflict: boolean;
  register: UseFormRegister<ServiceDeskFormValues>;
  setNameConflict: (value: boolean) => void;
}) {
  return (
    <form
      onSubmit={handleSubmit((values) => createMutation.mutate(values))}
      noValidate
      className="mx-auto max-w-xl space-y-4"
    >
      <p className="text-sm text-gray-500">
        Cadastre a mesa com o nome interno e, se quiser, um nome de exibição
        para o cliente.
      </p>
      {cloneSource && (
        <p className="text-sm text-gray-700">
          {`Duplicando "${cloneSource}": só o nome é copiado. Ajuste as configurações da mesa nova depois de criar.`}
        </p>
      )}
      <EzCardItem flat className="space-y-4 p-5">
        <EzTextInput
          id="service-desk-name"
          label="Nome"
          required
          autoFocus
          hasError={!!errors.name || nameConflict}
          message={errors.name?.message}
          {...register('name', {
            onChange: () => setNameConflict(false),
          })}
        />
        <EzTextInput
          id="service-desk-display-name"
          label="Nome de exibição"
          {...register('displayName')}
        />
        <EzTextArea
          id="service-desk-description"
          label="Descrição"
          rows={3}
          {...register('description')}
        />
        <div className="flex justify-end">
          <EzButton type="submit" loading={createMutation.isPending}>
            Criar
          </EzButton>
        </div>
      </EzCardItem>
      {createMutation.isError && (
        <EzAlert variant="error">
          {apiErrorMessage(createMutation.error, CREATE_ERROR_FALLBACK)}
        </EzAlert>
      )}
    </form>
  );
}
