import type { Dispatch, SetStateAction } from 'react';
import { EzAlert, EzButton, EzTextInput } from '../ds';
import type { GeneralDraft } from './organizationsPageTypes';

interface OrganizationGeneralFormProps {
  acronymValue: string;
  legalNameValue: string;
  nameValue: string;
  setGeneralDraft: Dispatch<SetStateAction<GeneralDraft | null>>;
  generalErrors: Partial<Record<keyof GeneralDraft, string>>;
  setGeneralErrors: Dispatch<
    SetStateAction<Partial<Record<keyof GeneralDraft, string>>>
  >;
  generalSaveError: string | null;
  setGeneralSaveError: (message: string | null) => void;
  generalDirty: boolean;
  saveGeneral: () => void;
  saveGeneralMutation: { isPending: boolean; isSuccess: boolean };
}

export function OrganizationGeneralForm({
  acronymValue,
  legalNameValue,
  nameValue,
  setGeneralDraft,
  generalErrors,
  setGeneralErrors,
  generalSaveError,
  setGeneralSaveError,
  generalDirty,
  saveGeneral,
  saveGeneralMutation,
}: OrganizationGeneralFormProps) {
  return (
    <form
      aria-label="Dados cadastrais do cliente"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        saveGeneral();
      }}
      className="space-y-3"
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[2fr_2fr_1fr]">
        <EzTextInput
          id="org-legal-name-edit"
          label="Razão Social"
          value={legalNameValue}
          hasError={!!generalErrors.legalName}
          message={generalErrors.legalName}
          onChange={(e) => {
            setGeneralDraft((prev) =>
              prev ? { ...prev, legalName: e.target.value } : prev,
            );
            setGeneralErrors((prev) => ({
              ...prev,
              legalName: undefined,
            }));
          }}
        />
        <EzTextInput
          id="org-name-edit"
          label="Nome Fantasia"
          value={nameValue}
          hasError={!!generalErrors.name}
          message={generalErrors.name}
          onChange={(e) => {
            setGeneralDraft((prev) =>
              prev ? { ...prev, name: e.target.value } : prev,
            );
            setGeneralErrors((prev) => ({
              ...prev,
              name: undefined,
            }));
          }}
        />
        <EzTextInput
          label="Acrônimo"
          maxLength={32}
          value={acronymValue}
          autoComplete="off"
          placeholder="Ex. abc"
          hasError={!!generalErrors.acronym}
          message={generalErrors.acronym ?? 'Sufixo dos repositórios.'}
          onChange={(e) => {
            const acronym = e.target.value;
            setGeneralDraft((prev) => (prev ? { ...prev, acronym } : prev));
            setGeneralErrors((prev) => ({ ...prev, acronym: undefined }));
            setGeneralSaveError(null);
          }}
        />
      </div>
      {generalSaveError && (
        <EzAlert variant="error" onClose={() => setGeneralSaveError(null)}>
          {generalSaveError}
        </EzAlert>
      )}
      <div className="flex items-center justify-end gap-3">
        <span aria-live="polite" className="text-xs text-gray-600">
          {saveGeneralMutation.isPending
            ? 'Salvando…'
            : generalDirty
              ? 'Alterações não salvas'
              : saveGeneralMutation.isSuccess
                ? 'Salvo'
                : null}
        </span>
        <EzButton
          type="submit"
          size="small"
          label="Salvar alterações"
          loading={saveGeneralMutation.isPending}
          disabled={!generalDirty}
          disabledReason="Nenhuma alteração para salvar."
        />
      </div>
    </form>
  );
}
