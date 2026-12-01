import { useEffect, useState } from 'react';
import type { UseMutationResult } from '@tanstack/react-query';
import { EzAlert, EzSpinner, EzTabs } from '../ds';
// O EzEmptyCard do barrel (EzCardItem) não tem variant de erro nem onRetry; o standalone tem.
import { EzEmptyCard } from '../ds/EzEmptyCard';
import { apiErrorMessage } from '../../hooks/useUsers';
import {
  useTechnicalGroup,
  useUpdateTechnicalGroup,
  useDeleteTechnicalGroup,
  useTechnicalGroupMemberMutations,
  useTechnicalGroupOrganizationMutations,
  useTechnicalGroupServiceDeskMutations,
} from '../../hooks/useTechnicalGroups';
import { ACTION_ERROR_FALLBACK, type InfoDraft } from './technicalGroupsCommon';
import {
  useAllOrganizations,
  useAllServiceDesks,
  useAllUsers,
} from './TechnicalGroupsDetailQueries';
import { TechnicalGroupsDetailInfoTab } from './TechnicalGroupsDetailInfoTab';
import {
  LoadErrorAlert,
  TechnicalGroupsDetailAccessTab,
  TechnicalGroupsDetailTeamTab,
} from './TechnicalGroupsDetailLinkTabs';
import { TechnicalGroupsDetailDeleteControls } from './TechnicalGroupsDetailDeleteControls';

// Detalhe de um grupo de atendentes, tirado da TechnicalGroupsPage (issue 643). Os hooks
// ficam aqui, na mesma ordem de antes, porque o estado coordena as abas (rascunho, erro da
// seção, confirmação de exclusão) e as consultas saem todas ao montar. As abas e os
// controles de exclusão só recebem props.

type DetailTab = 'info' | 'team' | 'access';

const sameInfo = (a: InfoDraft, b: InfoDraft) =>
  a.name === b.name &&
  a.description === b.description &&
  a.dailyWorklogEmailEnabled === b.dailyWorklogEmailEnabled &&
  a.scheduleEnabled === b.scheduleEnabled;

export function TechnicalGroupsDetail({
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
        <TechnicalGroupsDetailInfoTab
          draft={draft}
          setEdits={setEdits}
          dirty={dirty}
          updateMutation={updateMutation}
          run={run}
        />
      )}

      {tab === 'team' && isUsersError && (
        <LoadErrorAlert
          message="Não foi possível carregar os usuários."
          onRetry={() => void refetchUsers()}
        />
      )}
      {tab === 'team' && (
        <TechnicalGroupsDetailTeamTab
          group={group}
          allUsers={allUsers}
          addMember={addMember}
          removeMember={removeMember}
          run={run}
        />
      )}

      {tab === 'access' && (
        <TechnicalGroupsDetailAccessTab
          group={group}
          allOrganizations={allOrganizations}
          isOrganizationsError={isOrganizationsError}
          refetchOrganizations={refetchOrganizations}
          allServiceDesks={allServiceDesks}
          isServiceDesksError={isServiceDesksError}
          refetchServiceDesks={refetchServiceDesks}
          addOrganization={addOrganization}
          removeOrganization={removeOrganization}
          addServiceDesk={addServiceDesk}
          removeServiceDesk={removeServiceDesk}
          run={run}
        />
      )}

      <TechnicalGroupsDetailDeleteControls
        group={group}
        confirmingDelete={confirmingDelete}
        setConfirmingDelete={setConfirmingDelete}
        deleteMutation={deleteMutation}
        confirmDelete={confirmDelete}
      />
    </div>
  );
}
