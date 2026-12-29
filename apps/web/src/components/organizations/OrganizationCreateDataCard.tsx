import { Search } from 'lucide-react';
import type {
  FieldErrors,
  UseFormGetValues,
  UseFormRegister,
} from 'react-hook-form';
import { EzAlert, EzButton, EzComboBox, EzTextInput } from '../ds';
import type { OrgFormValues } from './organizationFormSchemas';
import type { OrganizationMutation } from './organizationsPageTypes';

interface OrganizationCreateDataCardProps {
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

export function OrganizationCreateDataCard({
  register,
  getValues,
  errors,
  documentType,
  isCnpjDataLocked,
  setIsCnpjDataLocked,
  cnpjLookupMutation,
  cnpjLookupError,
  setCnpjLookupError,
}: OrganizationCreateDataCardProps) {
  return (
    <div className="bg-surface rounded-[8px] border border-gray-200 p-4 space-y-4">
      <div className="border-b border-gray-100 pb-2.5 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">Nova Empresa</h2>
          <p className="text-xs text-gray-500">
            Preencha os dados cadastrais do cliente.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-6 gap-3.5">
        <div className="md:col-span-2">
          <EzComboBox
            id="org-document-type"
            label="Tipo de Documento"
            {...register('documentType')}
          >
            <option value="CNPJ">CNPJ (Pessoa Jurídica)</option>
            <option value="CPF">CPF (Pessoa Física)</option>
          </EzComboBox>
        </div>

        {documentType === 'CPF' ? (
          <div className="md:col-span-2">
            <EzTextInput
              id="org-cpf"
              label="CPF"
              placeholder="000.000.000-00"
              {...register('cpf')}
            />
          </div>
        ) : (
          <div className="md:col-span-2 flex items-end gap-2">
            <div className="flex-1">
              <EzTextInput
                id="org-cnpj"
                label="CNPJ"
                placeholder="00.000.000/0000-00"
                disabled={isCnpjDataLocked}
                hasError={!!errors.cnpj}
                message={errors.cnpj?.message}
                {...register('cnpj')}
              />
            </div>
            <EzButton
              type="button"
              variant="secondary"
              leftIcon={Search}
              disabled={cnpjLookupMutation.isPending || isCnpjDataLocked}
              onClick={() => {
                const cnpj = getValues('cnpj');
                if (cnpj) cnpjLookupMutation.mutate(cnpj);
              }}
            >
              Buscar CNPJ
            </EzButton>
          </div>
        )}

        <div className="md:col-span-2">
          <EzTextInput
            id="org-work-folder"
            label="Pasta de Trabalho"
            {...register('workFolder')}
          />
        </div>

        <div className="md:col-span-3">
          <EzTextInput
            id="org-name"
            label="Nome Fantasia"
            hasError={!!errors.name}
            message={errors.name?.message}
            {...register('name')}
          />
        </div>

        <div className="md:col-span-3 flex items-end gap-2">
          <div className="flex-1">
            <EzTextInput
              id="org-legal-name"
              label="Razão Social"
              disabled={isCnpjDataLocked}
              message={
                isCnpjDataLocked
                  ? 'Dado oficial da Receita Federal — obtido via Buscar CNPJ.'
                  : undefined
              }
              {...register('legalName')}
            />
          </div>
          {isCnpjDataLocked && (
            <EzButton
              type="button"
              variant="tertiary"
              size="small"
              onClick={() => setIsCnpjDataLocked(false)}
            >
              Editar manualmente
            </EzButton>
          )}
        </div>

        <div className="md:col-span-2">
          <EzTextInput
            label="Acrônimo"
            maxLength={32}
            autoComplete="off"
            placeholder="Ex. abc"
            hasError={!!errors.acronym}
            message={errors.acronym?.message ?? 'Sufixo dos repositórios.'}
            {...register('acronym')}
          />
        </div>
        <div className="md:col-span-2">
          <EzTextInput
            id="org-state-registration"
            label="Inscrição Estadual"
            {...register('stateRegistration')}
          />
        </div>
        <div className="md:col-span-2">
          <EzTextInput
            id="org-municipal-registration"
            label="Inscrição Municipal"
            {...register('municipalRegistration')}
          />
        </div>
      </div>

      {cnpjLookupError && (
        <EzAlert variant="error" onClose={() => setCnpjLookupError(null)}>
          {cnpjLookupError}
        </EzAlert>
      )}
    </div>
  );
}
