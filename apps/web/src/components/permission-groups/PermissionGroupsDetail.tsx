import { useEffect, useMemo, useState } from 'react';
import type { UseMutationResult } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { EzButton, EzSpinner, EzTabs } from '../ds';
import { apiErrorMessage } from '../../hooks/useUsers';
import {
  usePermissionGroup,
  usePermissionCatalog,
  useUpdatePermissionGroup,
  useUpdatePermissionGroupPermissions,
  useDeletePermissionGroup,
  usePermissionGroupUserMutations,
  usePermissionGroupTechnicalGroupMutations,
} from '../../hooks/usePermissionGroups';
import {
  ACTION_ERROR_FALLBACK,
  plural,
  sameSet,
  type DetailTab,
  type Notify,
  type PendingRemoval,
} from './permissionGroupsCommon';
import {
  USER_SEARCH_DEBOUNCE_MS,
  useAllTechnicalGroups,
  useUserSearch,
} from './PermissionGroupsDetailQueries';
import { PermissionGroupsDetailInfoTab } from './PermissionGroupsDetailInfoTab';
import { PermissionGroupsDetailPermissionsTab } from './PermissionGroupsDetailPermissionsTab';
import { PermissionGroupsDetailLinksTab } from './PermissionGroupsDetailLinksTab';
import { PermissionGroupsDetailSaveDialog } from './PermissionGroupsDetailSaveDialog';
import { PermissionGroupsDetailConfirmDialogs } from './PermissionGroupsDetailConfirmDialogs';

// Detalhe do grupo de permissões (issue 651). Os hooks ficam aqui, na mesma ordem de antes,
// porque o rascunho, o `run` e os diálogos coordenam as abas: o erro de qualquer ação vai para o
// mesmo aviso da página, e o rascunho sujo avisa a página. As abas e os diálogos só recebem props.
// As condições que montam cada aba ficam aqui, para a árvore e os ramos serem os do original.
export function PermissionGroupsDetail({
  groupId,
  onNotify,
  onDeleted,
  onDirtyChange,
}: {
  groupId: string;
  onNotify: Notify;
  onDeleted: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { data: group, isLoading } = usePermissionGroup(groupId);
  const { data: catalog } = usePermissionCatalog();
  const [tab, setTab] = useState<DetailTab>('info');
  const [pendingTab, setPendingTab] = useState<DetailTab | null>(null);
  const updateMutation = useUpdatePermissionGroup(groupId);
  const updatePermissionsMutation =
    useUpdatePermissionGroupPermissions(groupId);
  const deleteMutation = useDeletePermissionGroup();
  const { addUser, removeUser } = usePermissionGroupUserMutations(groupId);
  const { addTechnicalGroup, removeTechnicalGroup } =
    usePermissionGroupTechnicalGroupMutations(groupId);

  const [userSearch, setUserSearch] = useState('');
  const [debouncedUserSearch, setDebouncedUserSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedUserSearch(userSearch.trim()),
      USER_SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [userSearch]);
  const {
    data: foundUsers,
    isError: isUserSearchError,
    isFetching: isUserSearchFetching,
  } = useUserSearch(debouncedUserSearch);
  const userListStatus = isUserSearchError
    ? 'error'
    : isUserSearchFetching || userSearch.trim() !== debouncedUserSearch
      ? 'loading'
      : undefined;
  const { data: allTechnicalGroups } = useAllTechnicalGroups();

  const [confirmingSave, setConfirmingSave] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemoval | null>(
    null,
  );

  // Rascunhos: só existem depois da primeira edição e voltam ao valor do servidor sempre que ele
  // muda (ex.: depois de Salvar ou de uma edição externa), em vez de nascerem no primeiro render.
  const [infoEdits, setInfoEdits] = useState<{
    name: string;
    description: string;
  } | null>(null);
  const [permissionEdits, setPermissionEdits] = useState<Set<string> | null>(
    null,
  );

  const serverKeys = useMemo(
    () => new Set(group?.permissions ?? []),
    [group?.permissions],
  );
  const serverKeysSignature = [...serverKeys].sort().join('|');
  const infoDraft =
    infoEdits ??
    (group ? { name: group.name, description: group.description ?? '' } : null);
  const selectedKeys = permissionEdits ?? serverKeys;
  const infoDirty =
    !!infoEdits &&
    !!group &&
    (infoEdits.name !== group.name ||
      infoEdits.description !== (group.description ?? ''));
  const permissionsDirty =
    !!permissionEdits && !sameSet(permissionEdits, serverKeys);
  const dirty = infoDirty || permissionsDirty;

  useEffect(() => {
    setPermissionEdits(null);
  }, [groupId, serverKeysSignature]);

  useEffect(() => {
    setInfoEdits(null);
  }, [groupId, group?.name, group?.description]);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const categories = useMemo(() => {
    const byCategory = new Map<string, { key: string; label: string }[]>();
    for (const entry of catalog ?? []) {
      const list = byCategory.get(entry.category) ?? [];
      list.push({ key: entry.key, label: entry.label });
      byCategory.set(entry.category, list);
    }
    return Array.from(byCategory.entries());
  }, [catalog]);

  // Roda a mutação e avisa o resultado por toast; cada chamada resolve a sua própria promessa.
  const run = <V,>(
    mutation: UseMutationResult<unknown, unknown, V>,
    variables: V,
    success: string,
  ) =>
    mutation.mutateAsync(variables).then(
      () => onNotify('success', success),
      (error: unknown) =>
        onNotify('error', apiErrorMessage(error, ACTION_ERROR_FALLBACK)),
    );

  if (isLoading || !group || !infoDraft) {
    return (
      <div className="p-8">
        <EzSpinner label="Carregando grupo…" />
      </div>
    );
  }

  const toggleKey = (key: string, checked: boolean) => {
    setPermissionEdits(() => {
      const next = new Set(selectedKeys);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const toggleCategory = (keys: string[], checked: boolean) => {
    setPermissionEdits(() => {
      const next = new Set(selectedKeys);
      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  };

  const tabDirty =
    tab === 'info'
      ? infoDirty
      : tab === 'permissions'
        ? permissionsDirty
        : false;
  const changeTab = (next: DetailTab) => {
    if (next === tab) return;
    if (tabDirty) setPendingTab(next);
    else setTab(next);
  };
  const confirmTabChange = () => {
    if (!pendingTab) return;
    setInfoEdits(null);
    setPermissionEdits(null);
    setTab(pendingTab);
    setPendingTab(null);
  };

  const labelOf = (key: string) =>
    (catalog ?? []).find((entry) => entry.key === key)?.label ?? key;
  const addedKeys = [...selectedKeys].filter((key) => !serverKeys.has(key));
  const removedKeys = [...serverKeys].filter((key) => !selectedKeys.has(key));

  // O detalhe em cache pode ser parcial (a API do PATCH devolve só a linha do grupo).
  const userMembers = group.userMembers ?? [];
  const technicalGroupLinks = group.technicalGroupLinks ?? [];
  const userCount = userMembers.length;
  const technicalGroupCount = technicalGroupLinks.length;
  const affectedText =
    `${plural(userCount, 'usuário vinculado diretamente', 'usuários vinculados diretamente')} e ` +
    `${plural(technicalGroupCount, 'grupo de atendentes vinculado', 'grupos de atendentes vinculados')}`;

  const confirmSave = () => {
    void run(
      updatePermissionsMutation,
      Array.from(selectedKeys),
      'Permissões salvas',
    ).finally(() => setConfirmingSave(false));
  };

  const confirmRemoval = () => {
    if (!pendingRemoval) return;
    const { kind, id } = pendingRemoval;
    const done = () => setPendingRemoval(null);
    if (kind === 'user')
      void run(removeUser, id, 'Usuário desvinculado').finally(done);
    else
      void run(
        removeTechnicalGroup,
        id,
        'Grupo de atendentes desvinculado',
      ).finally(done);
  };
  const removalPending = removeUser.isPending || removeTechnicalGroup.isPending;

  const confirmDelete = () => {
    deleteMutation.mutateAsync(groupId).then(onDeleted, (error: unknown) => {
      setConfirmingDelete(false);
      onNotify('error', apiErrorMessage(error, ACTION_ERROR_FALLBACK));
    });
  };

  const linkedUserIds = new Set(userMembers.map((m) => m.user.id));
  const availableUsers = (foundUsers ?? []).filter(
    (u) => !linkedUserIds.has(u.id),
  );

  const linkedTechnicalGroupIds = new Set(
    technicalGroupLinks.map((l) => l.technicalGroup.id),
  );
  const availableTechnicalGroups = (allTechnicalGroups ?? []).filter(
    (g) => !linkedTechnicalGroupIds.has(g.id),
  );

  return (
    <div className="space-y-5 p-5">
      <h2 className="text-[18px] font-semibold text-gray-900">{group.name}</h2>

      <EzTabs
        tabs={[
          { id: 'info', label: 'Informações' },
          { id: 'permissions', label: 'Permissões' },
          { id: 'links', label: 'Vínculos' },
        ]}
        activeTab={tab}
        onChange={(id) => changeTab(id as DetailTab)}
      />

      {tab === 'info' && (
        <PermissionGroupsDetailInfoTab
          infoDraft={infoDraft}
          setInfoEdits={setInfoEdits}
          infoDirty={infoDirty}
          updateMutation={updateMutation}
        />
      )}

      {tab === 'permissions' && (
        <PermissionGroupsDetailPermissionsTab
          categories={categories}
          selectedKeys={selectedKeys}
          toggleCategory={toggleCategory}
          toggleKey={toggleKey}
          permissionsDirty={permissionsDirty}
          setConfirmingSave={setConfirmingSave}
        />
      )}

      {tab === 'links' && (
        <PermissionGroupsDetailLinksTab
          availableUsers={availableUsers}
          userMembers={userMembers}
          setUserSearch={setUserSearch}
          userListStatus={userListStatus}
          run={run}
          addUser={addUser}
          setPendingRemoval={setPendingRemoval}
          availableTechnicalGroups={availableTechnicalGroups}
          technicalGroupLinks={technicalGroupLinks}
          addTechnicalGroup={addTechnicalGroup}
        />
      )}

      <div className="flex items-center justify-end gap-3">
        <EzButton
          variant="danger"
          size="small"
          leftIcon={Trash2}
          onClick={() => setConfirmingDelete(true)}
        >
          Excluir grupo
        </EzButton>
      </div>

      <PermissionGroupsDetailSaveDialog
        confirmingSave={confirmingSave}
        group={group}
        updatePermissionsMutation={updatePermissionsMutation}
        confirmSave={confirmSave}
        setConfirmingSave={setConfirmingSave}
        addedKeys={addedKeys}
        removedKeys={removedKeys}
        labelOf={labelOf}
        affectedText={affectedText}
        technicalGroupCount={technicalGroupCount}
      />

      <PermissionGroupsDetailConfirmDialogs
        group={group}
        pendingRemoval={pendingRemoval}
        setPendingRemoval={setPendingRemoval}
        removalPending={removalPending}
        confirmRemoval={confirmRemoval}
        confirmingDelete={confirmingDelete}
        setConfirmingDelete={setConfirmingDelete}
        affectedText={affectedText}
        deleteMutation={deleteMutation}
        confirmDelete={confirmDelete}
        pendingTab={pendingTab}
        setPendingTab={setPendingTab}
        confirmTabChange={confirmTabChange}
      />
    </div>
  );
}
