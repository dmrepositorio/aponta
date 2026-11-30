import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, type UseMutationResult } from '@tanstack/react-query';
import { ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
import {
  EzAlert,
  EzButton,
  EzCardItem,
  EzCheck,
  EzDialog,
  EzDoubleList,
  EzListItem,
  EzModal,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
  EzTabs,
  EzTextArea,
  EzTextInput,
  EzToast,
} from '../components/ds';
// O EzEmptyCard do barrel (EzCardItem) não tem variant de erro nem onRetry; o standalone tem.
import { EzEmptyCard } from '../components/ds/EzEmptyCard';
import { api } from '../lib/api';
import { apiErrorMessage } from '../hooks/useUsers';
import {
  useTechnicalGroups,
  useTechnicalGroup,
  useCreateTechnicalGroup,
  useUpdateTechnicalGroup,
  useDeleteTechnicalGroup,
  useTechnicalGroupMemberMutations,
  useTechnicalGroupOrganizationMutations,
  useTechnicalGroupServiceDeskMutations,
} from '../hooks/useTechnicalGroups';

type DetailTab = 'info' | 'team' | 'access';

interface InfoDraft {
  name: string;
  description: string;
  dailyWorklogEmailEnabled: boolean;
  scheduleEnabled: boolean;
}

const sameInfo = (a: InfoDraft, b: InfoDraft) =>
  a.name === b.name &&
  a.description === b.description &&
  a.dailyWorklogEmailEnabled === b.dailyWorklogEmailEnabled &&
  a.scheduleEnabled === b.scheduleEnabled;

const TOAST_MS = 4000;
const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;
// Busca por nome sem caixa e sem acento.
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const ACTION_ERROR_FALLBACK =
  'Não foi possível concluir a ação. Tente novamente.';

interface SimpleUser {
  id: string;
  name: string;
  email: string;
}

interface SimpleRef {
  id: string;
  name: string;
}

function useAllUsers() {
  return useQuery({
    queryKey: ['users', 'all'],
    queryFn: async () => {
      const { data } = await api.get<SimpleUser[]>('/users');
      return data;
    },
  });
}

function useAllOrganizations() {
  return useQuery({
    queryKey: ['organizations', 'all'],
    queryFn: async () => {
      const { data } = await api.get<SimpleRef[]>('/organizations');
      return data;
    },
  });
}

function useAllServiceDesks() {
  return useQuery({
    queryKey: ['service-desks', 'all'],
    queryFn: async () => {
      const { data } = await api.get<SimpleRef[]>('/service-desks');
      return data;
    },
  });
}

function LoadErrorAlert({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <EzAlert
      variant="error"
      action={
        <EzButton
          variant="secondary"
          size="small"
          label="Tentar novamente"
          onClick={onRetry}
        />
      }
    >
      {message}
    </EzAlert>
  );
}

function CreateGroupModal({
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

function GroupDetail({
  groupId,
  onNotify,
  onDeleted,
  onDirtyChange,
}: {
  groupId: string;
  onNotify: (message: string) => void;
  onDeleted: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const {
    data: group,
    isLoading,
    isError: isGroupError,
    refetch: refetchGroup,
  } = useTechnicalGroup(groupId);
  const [tab, setTab] = useState<DetailTab>('info');
  const updateMutation = useUpdateTechnicalGroup(groupId);
  const deleteMutation = useDeleteTechnicalGroup();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { addMember, removeMember } = useTechnicalGroupMemberMutations(groupId);
  const { addOrganization, removeOrganization } =
    useTechnicalGroupOrganizationMutations(groupId);
  const { addServiceDesk, removeServiceDesk } =
    useTechnicalGroupServiceDeskMutations(groupId);

  const {
    data: allUsers,
    isError: isUsersError,
    refetch: refetchUsers,
  } = useAllUsers();
  const {
    data: allOrganizations,
    isError: isOrganizationsError,
    refetch: refetchOrganizations,
  } = useAllOrganizations();
  const {
    data: allServiceDesks,
    isError: isServiceDesksError,
    refetch: refetchServiceDesks,
  } = useAllServiceDesks();

  const [actionError, setActionError] = useState<string | null>(null);
  // Roda a mutação e mostra o resultado: toast de sucesso, ou o erro da API no alerta da seção.
  const run = <V,>(
    mutation: UseMutationResult<unknown, unknown, V>,
    variables: V,
    success: string,
  ) => {
    setActionError(null);
    mutation.mutate(variables, {
      onSuccess: () => onNotify(success),
      onError: (error) =>
        setActionError(apiErrorMessage(error, ACTION_ERROR_FALLBACK)),
    });
  };

  // Rascunho único da aba Informações: só existe depois da primeira edição e volta ao valor do
  // servidor sempre que um dos quatro campos muda lá (ex.: depois de Salvar ou edição externa).
  const [edits, setEdits] = useState<InfoDraft | null>(null);
  const serverInfo: InfoDraft | null = group
    ? {
        name: group.name,
        description: group.description ?? '',
        dailyWorklogEmailEnabled: group.dailyWorklogEmailEnabled,
        scheduleEnabled: group.scheduleEnabled,
      }
    : null;
  const draft = edits ?? serverInfo;
  const dirty = !!edits && !!serverInfo && !sameInfo(edits, serverInfo);

  useEffect(() => {
    setEdits(null);
  }, [
    groupId,
    serverInfo?.name,
    serverInfo?.description,
    serverInfo?.dailyWorklogEmailEnabled,
    serverInfo?.scheduleEnabled,
  ]);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  if (isGroupError && !group) {
    return (
      <div className="p-5">
        <EzEmptyCard
          variant="error"
          title="Não foi possível carregar o grupo."
          onRetry={() => void refetchGroup()}
        />
      </div>
    );
  }

  if (isLoading || !group || !draft) {
    return (
      <div className="p-8">
        <EzSpinner label="Carregando grupo…" />
      </div>
    );
  }

  const memberIds = new Set(group.members.map((m) => m.id));
  const availableUsers = (allUsers ?? []).filter((u) => !memberIds.has(u.id));

  const orgIds = new Set(group.organizationLinks.map((l) => l.organization.id));
  const availableOrganizations = (allOrganizations ?? []).filter(
    (o) => !orgIds.has(o.id),
  );

  const deskIds = new Set(group.serviceDeskLinks.map((l) => l.serviceDesk.id));
  const availableServiceDesks = (allServiceDesks ?? []).filter(
    (d) => !deskIds.has(d.id),
  );

  const memberCount = group.members.length;
  const organizationCount = group.organizationLinks.length;
  const serviceDeskCount = group.serviceDeskLinks.length;
  const deleteMessage =
    `O grupo "${group.name}" tem ${plural(memberCount, 'membro', 'membros')}, ` +
    `${plural(organizationCount, 'cliente vinculado', 'clientes vinculados')} e ` +
    `${plural(serviceDeskCount, 'mesa vinculada', 'mesas vinculadas')}. ` +
    'Os membros ficam sem grupo e os vínculos são removidos. Esta ação não pode ser desfeita.';

  const confirmDelete = () => {
    setActionError(null);
    deleteMutation.mutate(groupId, {
      onSuccess: onDeleted,
      onError: (error) => {
        setConfirmingDelete(false);
        setActionError(apiErrorMessage(error, ACTION_ERROR_FALLBACK));
      },
    });
  };

  return (
    <div className="space-y-5 p-5">
      <h2 className="text-[18px] font-semibold text-gray-900">{group.name}</h2>

      {actionError && (
        <EzAlert variant="error" onClose={() => setActionError(null)}>
          {actionError}
        </EzAlert>
      )}

      <EzTabs
        tabs={[
          { id: 'info', label: 'Informações' },
          { id: 'team', label: 'Equipe' },
          { id: 'access', label: 'Acessos' },
        ]}
        activeTab={tab}
        onChange={(id) => setTab(id as DetailTab)}
      />

      {tab === 'info' && (
        <div className="space-y-4">
          <EzTextInput
            id="tg-detail-name"
            label="Nome"
            value={draft.name}
            onChange={(e) => setEdits({ ...draft, name: e.target.value })}
          />
          <EzTextArea
            id="tg-detail-description"
            label="Descrição"
            value={draft.description}
            onChange={(e) =>
              setEdits({ ...draft, description: e.target.value })
            }
          />
          <EzCheck
            id="tg-daily-worklog"
            label="Enviar e-mail diário de apontamentos"
            checked={draft.dailyWorklogEmailEnabled}
            onChange={(e) =>
              setEdits({ ...draft, dailyWorklogEmailEnabled: e.target.checked })
            }
          />
          <EzCheck
            id="tg-schedule-enabled"
            label="Agenda habilitada"
            checked={draft.scheduleEnabled}
            onChange={(e) =>
              setEdits({ ...draft, scheduleEnabled: e.target.checked })
            }
          />
          <div className="flex items-center justify-end gap-3">
            {dirty && (
              <span className="text-[12px] font-medium text-gray-600">
                Alterações não salvas
              </span>
            )}
            <EzButton
              size="small"
              disabled={!dirty}
              loading={updateMutation.isPending}
              onClick={() => run(updateMutation, draft, 'Grupo salvo')}
            >
              Salvar
            </EzButton>
          </div>
        </div>
      )}

      {tab === 'team' && isUsersError && (
        <LoadErrorAlert
          message="Não foi possível carregar os usuários."
          onRetry={() => void refetchUsers()}
        />
      )}
      {tab === 'team' && (
        <EzDoubleList
          availableLabel="Usuários disponíveis"
          selectedLabel="Membros da equipe"
          available={availableUsers.map((u) => ({
            id: u.id,
            label: u.name,
            description: u.email,
          }))}
          selected={group.members.map((m) => ({
            id: m.id,
            label: m.name,
            description: m.email,
          }))}
          onAdd={(item) => run(addMember, String(item.id), 'Membro adicionado')}
          onRemove={(item) =>
            run(removeMember, String(item.id), 'Membro removido')
          }
        />
      )}

      {tab === 'access' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">Clientes</h3>
            {isOrganizationsError && (
              <LoadErrorAlert
                message="Não foi possível carregar os clientes."
                onRetry={() => void refetchOrganizations()}
              />
            )}
            <EzDoubleList
              availableLabel="Clientes disponíveis"
              selectedLabel="Clientes vinculados"
              available={availableOrganizations.map((o) => ({
                id: o.id,
                label: o.name,
              }))}
              selected={group.organizationLinks.map((l) => ({
                id: l.organization.id,
                label: l.organization.name,
              }))}
              onAdd={(item) =>
                run(addOrganization, String(item.id), 'Cliente vinculado')
              }
              onRemove={(item) =>
                run(removeOrganization, String(item.id), 'Cliente desvinculado')
              }
            />
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">
              Mesas de serviço
            </h3>
            {isServiceDesksError && (
              <LoadErrorAlert
                message="Não foi possível carregar as mesas de serviço."
                onRetry={() => void refetchServiceDesks()}
              />
            )}
            <EzDoubleList
              availableLabel="Mesas disponíveis"
              selectedLabel="Mesas vinculadas"
              available={availableServiceDesks.map((d) => ({
                id: d.id,
                label: d.name,
              }))}
              selected={group.serviceDeskLinks.map((l) => ({
                id: l.serviceDesk.id,
                label: l.serviceDesk.name,
              }))}
              onAdd={(item) =>
                run(addServiceDesk, String(item.id), 'Mesa vinculada')
              }
              onRemove={(item) =>
                run(removeServiceDesk, String(item.id), 'Mesa desvinculada')
              }
            />
          </div>
        </div>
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

      <EzDialog
        open={confirmingDelete}
        variant="danger"
        title="Excluir grupo"
        message={deleteMessage}
        confirmLabel="Excluir"
        confirmLoading={deleteMutation.isPending}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleteMutation.isPending) setConfirmingDelete(false);
        }}
      />
    </div>
  );
}

export function TechnicalGroupsPage() {
  const { data: groups, isLoading, isError, refetch } = useTechnicalGroups();
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [detailDirty, setDetailDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [query, setQuery] = useState('');
  const term = normalize(query.trim());
  const visibleGroups = (groups ?? []).filter(
    (group) => !term || normalize(group.name).includes(term),
  );

  const leaveDetail = () => {
    setDiscardOpen(false);
    setDetailDirty(false);
    setSelectedGroupId(null);
  };
  const requestBack = () =>
    detailDirty ? setDiscardOpen(true) : leaveDetail();

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title="Grupos de atendentes"
          showBackButton={!!selectedGroupId}
          onBack={requestBack}
        />
      }
    >
      {selectedGroupId ? (
        <EzCardItem flat className="p-0">
          <GroupDetail
            groupId={selectedGroupId}
            onNotify={setNotice}
            onDeleted={() => {
              setNotice('Grupo excluído');
              leaveDetail();
            }}
            onDirtyChange={setDetailDirty}
          />
        </EzCardItem>
      ) : (
        <EzCardItem flat className="overflow-hidden p-0">
          {groups && groups.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
              <div className="w-full max-w-xs">
                <EzTextInput
                  type="search"
                  size="slim"
                  aria-label="Buscar grupo"
                  placeholder="Buscar grupo"
                  leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <EzButton
                size="small"
                leftIcon={Plus}
                onClick={() => setIsCreateOpen(true)}
              >
                Novo grupo
              </EzButton>
            </div>
          )}

          {isLoading ? (
            <div className="p-8">
              <EzSpinner label="Carregando grupos…" />
            </div>
          ) : isError && !groups ? (
            <EzEmptyCard
              variant="error"
              title="Não foi possível carregar os grupos."
              onRetry={() => void refetch()}
            />
          ) : !groups || groups.length === 0 ? (
            <EzEmptyCard
              title="Nenhum grupo de atendentes cadastrado."
              action={
                <EzButton
                  size="small"
                  leftIcon={Plus}
                  onClick={() => setIsCreateOpen(true)}
                >
                  Novo grupo
                </EzButton>
              }
            />
          ) : visibleGroups.length === 0 ? (
            <EzEmptyCard
              icon={Search}
              title="Nenhum grupo encontrado"
              description="Tente outro nome."
              action={
                <EzButton
                  variant="secondary"
                  size="small"
                  label="Limpar busca"
                  onClick={() => setQuery('')}
                />
              }
            />
          ) : (
            <div className="divide-y divide-gray-100 p-2">
              {visibleGroups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setSelectedGroupId(group.id)}
                  className="block w-full text-left"
                >
                  <EzListItem
                    description={group.description ?? undefined}
                    className="rounded-[8px]"
                    trailing={
                      <>
                        {group._count && (
                          <span className="flex items-center gap-1.5 text-[12px] font-medium text-gray-500">
                            <span>
                              {plural(
                                group._count.members,
                                'membro',
                                'membros',
                              )}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {plural(
                                group._count.serviceDeskLinks,
                                'mesa',
                                'mesas',
                              )}
                            </span>
                          </span>
                        )}
                        <ChevronRight
                          className="h-4 w-4 text-gray-400"
                          aria-hidden="true"
                          data-testid="group-row-chevron"
                        />
                      </>
                    }
                  >
                    {group.name}
                  </EzListItem>
                </button>
              ))}
            </div>
          )}
        </EzCardItem>
      )}

      <EzDialog
        open={discardOpen}
        variant="warning"
        title="Descartar alterações?"
        message="As alterações não salvas deste grupo serão perdidas."
        onCancel={() => setDiscardOpen(false)}
        onConfirm={leaveDetail}
      />

      {isCreateOpen && (
        <CreateGroupModal
          onClose={() => setIsCreateOpen(false)}
          onNotify={setNotice}
        />
      )}

      {notice && (
        <div className="pointer-events-none fixed right-4 top-4 z-40 w-[calc(100%-2rem)] max-w-sm">
          <EzToast
            variant="success"
            title={notice}
            onClose={() => setNotice(null)}
          />
        </div>
      )}
    </EzPageLayout>
  );
}

export default TechnicalGroupsPage;
