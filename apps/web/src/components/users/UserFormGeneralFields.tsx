import { ReactNode } from 'react';
import { EzCheck, EzComboBox, EzTextInput } from '../ds';
import type { UserFormDraft, UserFormOption } from './UserForm';

// Campos da aba Geral do UserForm (#639). O rascunho, a validação e o envio ficam na aba,
// que é quem liga o erro do servidor ao campo e foca o primeiro inválido; aqui só se desenha.

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrador',
  AGENT_MASTER: 'Gerente de Atendimento',
  AGENT: 'Atendente',
  CLIENT_MASTER: 'Cliente Master',
  CLIENT: 'Cliente',
};

function Labeled({
  id,
  label,
  required,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="mb-0.5 text-[14px] font-medium leading-none text-gray-900"
      >
        {label}
        {required && (
          <>
            <span aria-hidden="true" className="ml-1 text-red-600">
              *
            </span>
            <span className="sr-only"> (obrigatório)</span>
          </>
        )}
      </label>
      {children}
    </div>
  );
}

export function UserFormGeneralFields({
  draft,
  setDraftField,
  errors,
  serverError,
  isNew,
  canChangeRole,
  roleChanged,
  organizations,
  technicalOptions,
  permissionOptions,
}: {
  draft: UserFormDraft;
  setDraftField: <K extends keyof UserFormDraft>(
    key: K,
    value: UserFormDraft[K],
  ) => void;
  errors: Partial<Record<keyof UserFormDraft, string>>;
  serverError: { email?: string; other?: string };
  isNew: boolean;
  canChangeRole: boolean;
  roleChanged: boolean;
  organizations: UserFormOption[] | undefined;
  technicalOptions: UserFormOption[];
  permissionOptions: UserFormOption[];
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <EzTextInput
        id="user-name"
        label="Nome"
        required
        autoComplete="off"
        value={draft.name}
        onChange={(e) => setDraftField('name', e.target.value)}
        hasError={!!errors.name}
        message={errors.name}
      />
      <EzTextInput
        id="user-email"
        label="E-mail"
        type="email"
        required
        autoComplete="off"
        spellCheck={false}
        value={draft.email}
        onChange={(e) => setDraftField('email', e.target.value)}
        hasError={!!(errors.email || serverError.email)}
        message={errors.email ?? serverError.email}
      />

      <Labeled id="user-role" label="Tipo" required>
        <EzComboBox
          id="user-role"
          aria-label="Tipo"
          required
          value={draft.role}
          disabled={!isNew && !canChangeRole}
          aria-describedby={
            !isNew && !canChangeRole ? 'user-role-blocked' : undefined
          }
          onChange={(e) => setDraftField('role', e.target.value)}
          hasError={!!errors.role}
          message={errors.role}
        >
          {isNew && <option value="">Selecione…</option>}
          {Object.entries(ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </EzComboBox>
        {!isNew && !canChangeRole && (
          <p id="user-role-blocked" className="text-xs text-gray-700">
            Requer permissão para alterar o tipo de usuário.
          </p>
        )}
        {roleChanged && (
          <p className="text-xs text-gray-700">
            Trocar o tipo não troca os grupos de permissões já vinculados.
            Revise-os abaixo, se for preciso.
          </p>
        )}
      </Labeled>
      <Labeled id="user-organization" label="Cliente">
        <EzComboBox
          id="user-organization"
          value={draft.organizationId}
          onChange={(e) => setDraftField('organizationId', e.target.value)}
        >
          <option value="">Nenhum</option>
          {(organizations ?? []).map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </EzComboBox>
      </Labeled>

      <EzTextInput
        id="user-phone"
        label="Telefone"
        type="tel"
        autoComplete="off"
        value={draft.phone}
        onChange={(e) => setDraftField('phone', e.target.value)}
        hasError={!!errors.phone}
        message={errors.phone}
      />
      <EzTextInput
        id="user-extension"
        label="Ramal"
        autoComplete="off"
        value={draft.extension}
        onChange={(e) => setDraftField('extension', e.target.value)}
        hasError={!!errors.extension}
        message={errors.extension}
      />

      <Labeled id="user-technical-group" label="Grupo de atendentes">
        <EzComboBox
          id="user-technical-group"
          value={draft.technicalGroupId}
          onChange={(e) => setDraftField('technicalGroupId', e.target.value)}
        >
          <option value="">Nenhum</option>
          {technicalOptions.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </EzComboBox>
      </Labeled>

      <fieldset className="space-y-2 md:col-span-2">
        <legend className="mb-1 text-[14px] font-medium text-gray-900">
          Grupos de permissões
        </legend>
        {permissionOptions.length === 0 ? (
          <p className="text-sm text-gray-500">
            Nenhum grupo de permissões cadastrado.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {permissionOptions.map((group) => (
              <EzCheck
                key={group.id}
                id={`user-pg-${group.id}`}
                label={group.name}
                checked={draft.permissionGroupIds.includes(group.id)}
                onChange={() =>
                  setDraftField(
                    'permissionGroupIds',
                    draft.permissionGroupIds.includes(group.id)
                      ? draft.permissionGroupIds.filter((id) => id !== group.id)
                      : [...draft.permissionGroupIds, group.id],
                  )
                }
              />
            ))}
          </div>
        )}
      </fieldset>
    </div>
  );
}
