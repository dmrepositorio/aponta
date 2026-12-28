import type {
  FieldErrors,
  UseFormGetValues,
  UseFormHandleSubmit,
  UseFormRegister,
} from 'react-hook-form';
import { EzAlert, EzButton } from '../ds';
import { OrganizationCreateDataCard } from './OrganizationCreateDataCard';
import { OrganizationCreateBillingCard } from './OrganizationCreateBillingCard';
import type { OrgFormValues } from './organizationFormSchemas';
import type { OrganizationMutation } from './organizationsPageTypes';

interface OrganizationCreateFormProps {
  handleSubmit: UseFormHandleSubmit<OrgFormValues>;
  createMutation: OrganizationMutation<OrgFormValues>;
  createError: string | null;
  setCreateError: (message: string | null) => void;
  backToList: () => void;
  register: UseFormRegister<OrgFormValues>;
  getValues: UseFormGetValues<OrgFormValues>;
  errors: FieldErrors<OrgFormValues>;
  documentType: OrgFormValues['documentType'];
  isCnpjDataLocked: boolean;
  setIsCnpjDataLocked: (locked: boolean) => void;
  cnpjLookupMutation: OrganizationMutation<string>;
  cnpjLookupError: string | null;
  setCnpjLookupError: (message: string | null) => void;
}

export function OrganizationCreateForm({
  handleSubmit,
  createMutation,
  createError,
  setCreateError,
  backToList,
  register,
  getValues,
  errors,
  documentType,
  isCnpjDataLocked,
  setIsCnpjDataLocked,
  cnpjLookupMutation,
  cnpjLookupError,
  setCnpjLookupError,
}: OrganizationCreateFormProps) {
  return (
    <form
      onSubmit={handleSubmit((values) => createMutation.mutate(values))}
      noValidate
      className="p-5 space-y-5"
    >
      {createError && (
        <EzAlert variant="error" onClose={() => setCreateError(null)}>
          {createError}
        </EzAlert>
      )}
      <OrganizationCreateDataCard
        register={register}
        getValues={getValues}
        errors={errors}
        documentType={documentType}
        isCnpjDataLocked={isCnpjDataLocked}
        setIsCnpjDataLocked={setIsCnpjDataLocked}
        cnpjLookupMutation={cnpjLookupMutation}
        cnpjLookupError={cnpjLookupError}
        setCnpjLookupError={setCnpjLookupError}
      />

      <OrganizationCreateBillingCard
        register={register}
        dueDayError={errors.billingDueDay?.message}
      />

      <div className="flex justify-end gap-3 pt-2">
        <EzButton type="button" variant="tertiary" onClick={backToList}>
          Cancelar
        </EzButton>
        <EzButton type="submit" disabled={createMutation.isPending}>
          Cadastrar
        </EzButton>
      </div>
    </form>
  );
}
