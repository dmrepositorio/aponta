import { FormEvent, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '../../lib/api';
import { useHasPermission } from '../../hooks/usePermissions';
import { usePermissionGroups } from '../../hooks/usePermissionGroups';
import { useTechnicalGroups } from '../../hooks/useTechnicalGroups';
import {
  UserInput,
  UserListItem,
  apiErrorMessage,
  apiErrorStatus,
  useCreateUser,
  useUpdateUser,
} from '../../hooks/useUsers';
import { ActiveTag } from '../ActiveTag';
import { useMesaSave } from '../mesaSave';
import {
  EzAlert,
  EzButton,
  EzCardItem,
  EzTabs,
  ezTabId,
  ezTabPanelId,
} from '../ds';
import { UserFormGeneralFields } from './UserFormGeneralFields';
import { UserFormSecurityPanel } from './UserFormSecurityPanel';

// As constantes moraram aqui até a #639; o reexport mantém o caminho público (a UsersPage importa `ROLE_LABELS` daqui).
export { USER_LINKS_FLAG } from './UserFormSecurityPanel';
export { ROLE_LABELS } from './UserFormGeneralFields';

/** Campos do formulário como texto; ver `buildPatch` para o que vai ao servidor. */
export interface UserFormDraft {
  name: string;
  email: string;
  role: string;
  phone: string;
  extension: string;
  organizationId: string;
  technicalGroupId: string;
  permissionGroupIds: string[];
}

const EMPTY: UserFormDraft = {
  name: '',
  email: '',
  role: '',
  phone: '',
  extension: '',
  organizationId: '',
  technicalGroupId: '',
  permissionGroupIds: [],
};

const draftOf = (user: UserListItem): UserFormDraft => ({
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone ?? '',
  extension: user.extension ?? '',
  organizationId: user.organizationId ?? '',
  technicalGroupId: user.technicalGroup?.id ?? '',
  permissionGroupIds: user.permissionGroups.map((group) => group.id),
});

// Limites iguais aos do DTO da API (a validação do servidor é a que vale).
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Nome é obrigatório')
    .max(120, 'Nome muito longo'),
  email: z
    .string()
    .trim()
    .min(1, 'E-mail é obrigatório')
    .max(254, 'E-mail inválido')
    .email('E-mail inválido'),
  role: z.string().min(1, 'Tipo é obrigatório'),
  phone: z.string().trim().max(30, 'Telefone muito longo'),
  extension: z.string().trim().max(20, 'Ramal muito longo'),
});

type Field = 'name' | 'email' | 'role' | 'phone' | 'extension';
const FIELD_ORDER: Field[] = ['name', 'email', 'role', 'phone', 'extension'];

function validate(draft: UserFormDraft): Partial<Record<Field, string>> {
  const result = schema.safeParse(draft);
  if (result.success) return {};
  const errors: Partial<Record<Field, string>> = {};
  for (const issue of result.error.issues)
    errors[issue.path[0] as Field] ??= issue.message;
  return errors;
}

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

/** O que mudou entre `base` e `draft`, no formato da API: `null` limpa os opcionais; vazio e igual não vai. */
function buildPatch(
  draft: UserFormDraft,
  base: UserFormDraft,
): Partial<UserInput> {
  const patch: Partial<UserInput> = {};
  for (const key of ['name', 'email'] as const) {
    if (draft[key].trim() !== base[key].trim()) patch[key] = draft[key].trim();
  }
  if (draft.role !== base.role) patch.role = draft.role;
  for (const key of [
    'phone',
    'extension',
    'organizationId',
    'technicalGroupId',
  ] as const) {
    if (draft[key].trim() !== base[key].trim())
      patch[key] = draft[key].trim() || null;
  }
  if (!sameSet(draft.permissionGroupIds, base.permissionGroupIds))
    patch.permissionGroupIds = draft.permissionGroupIds;
  return patch;
}

function focusField(id: string) {
  const el = document.getElementById(id);
  // EzSelect: o select nativo fica escondido, o foco vai para o controle visível ao lado.
  (el instanceof HTMLSelectElement
    ? el.parentElement?.querySelector('button')
    : el
  )?.focus();
}

export interface UserFormOption {
  id: string;
  name: string;
}
/** Lista da API mais o que o usuário já tem (a lista pode ainda estar carregando). */
const withCurrent = (
  list: UserFormOption[] | undefined,
  current: UserFormOption[],
) => [
  ...(list ?? []),
  ...current.filter((item) => !list?.some((other) => other.id === item.id)),
];

/**
 * Aba Geral: um rascunho, um Salvar, no modelo de salvamento da Mesa (DMTE-533). Sem `user`, cadastra
 * (sem senha: o usuário nasce com convite pendente); com `user`, edita só o que mudou.
 */
function GeneralPanel({
  user,
  onCreated,
}: {
  user?: UserListItem;
  onCreated?: (user: UserListItem) => void;
}) {
  const isNew = !user;
  const canChangeRole = useHasPermission('CHANGE_USER_ROLE');
  const [baseline, setBaseline] = useState<UserFormDraft>(() =>
    user ? draftOf(user) : EMPTY,
  );
  const [draft, setDraft] = useState(baseline);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<{
    email?: string;
    other?: string;
  }>({});
  const dirty = Object.keys(buildPatch(draft, baseline)).length > 0;
  const feedback = useMesaSave(dirty);
  const create = useCreateUser();
  const update = useUpdateUser(user?.id ?? '');
  const pending = create.isPending || update.isPending;

  const { data: technicalGroups } = useTechnicalGroups();
  const { data: permissionGroups } = usePermissionGroups();
  const { data: organizations } = useQuery({
    queryKey: ['organizations', 'options'],
    queryFn: async () =>
      (await api.get<UserFormOption[]>('/organizations')).data,
  });

  const errors = submitted ? validate(draft) : {};
  const set = <K extends keyof UserFormDraft>(
    key: K,
    value: UserFormDraft[K],
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (key === 'email')
      setServerError((prev) => ({ ...prev, email: undefined }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setSubmitted(true);
    const invalid = validate(draft);
    const first = FIELD_ORDER.find((field) => invalid[field]);
    if (first) return focusField(`user-${first}`);
    const patch = buildPatch(draft, baseline);
    if (!isNew && Object.keys(patch).length === 0) return;

    setServerError({});
    const sent = draft;
    // 409 é e-mail já cadastrado: o erro vai no campo.
    const fail = (error: unknown) =>
      setServerError(
        apiErrorStatus(error) === 409
          ? { email: apiErrorMessage(error) }
          : { other: apiErrorMessage(error) },
      );
    if (isNew) {
      create.mutate(patch, {
        onSuccess: (created) => {
          feedback.saved();
          onCreated?.(created);
        },
        onError: fail,
      });
    } else {
      update.mutate(patch, {
        onSuccess: () => {
          setBaseline(sent);
          feedback.saved();
        },
        onError: fail,
      });
    }
  };

  const noChanges = !isNew && !dirty;
  const roleChanged = !isNew && draft.role !== baseline.role;
  const technicalOptions = withCurrent(
    technicalGroups,
    user?.technicalGroup ? [user.technicalGroup] : [],
  );
  const permissionOptions = withCurrent(
    permissionGroups,
    user?.permissionGroups ?? [],
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div aria-live="polite">
        {dirty && (
          <p className="flex items-center gap-2 text-sm text-gray-700">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-brand-600"
            />
            Alterações não salvas.
          </p>
        )}
      </div>

      <UserFormGeneralFields
        draft={draft}
        setDraftField={set}
        errors={errors}
        serverError={serverError}
        isNew={isNew}
        canChangeRole={canChangeRole}
        roleChanged={roleChanged}
        organizations={organizations}
        technicalOptions={technicalOptions}
        permissionOptions={permissionOptions}
      />

      {serverError.other && (
        <EzAlert variant="error">{serverError.other}</EzAlert>
      )}

      <div className="flex items-center justify-end gap-3">
        {noChanges && (
          <p id="user-save-hint" className="text-xs text-gray-700">
            Sem alterações
          </p>
        )}
        <EzButton
          type="submit"
          label="Salvar"
          disabled={pending || noChanges}
          aria-describedby={noChanges ? 'user-save-hint' : undefined}
        />
      </div>
    </form>
  );
}

const TABS_ID = 'user-tabs';
const TABS = [
  { id: 'general', label: 'Geral' },
  { id: 'security', label: 'Segurança' },
];

/** Cadastro de um usuário: novo (só Geral) ou existente (Geral e Segurança). */
export function UserForm({
  user,
  onCreated,
}: {
  user?: UserListItem;
  onCreated?: (user: UserListItem) => void;
}) {
  const [tab, setTab] = useState('general');
  if (!user) return <GeneralPanel onCreated={onCreated} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-[18px] font-semibold text-gray-900">
          {user.name}
        </h2>
        <ActiveTag active={user.active} pending={user.pending} />
      </div>
      <EzTabs
        tabs={TABS}
        activeTab={tab}
        onChange={(id) => setTab(String(id))}
        idPrefix={TABS_ID}
      />
      <EzCardItem
        flat
        className="p-5 md:p-6"
        role="tabpanel"
        id={ezTabPanelId(TABS_ID, tab)}
        aria-labelledby={ezTabId(TABS_ID, tab)}
      >
        {/* Escondida, não desmontada: o rascunho da aba Geral sobrevive à troca de aba. */}
        <div hidden={tab !== 'general'}>
          <GeneralPanel user={user} />
        </div>
        {tab === 'security' && <UserFormSecurityPanel user={user} />}
      </EzCardItem>
    </div>
  );
}
