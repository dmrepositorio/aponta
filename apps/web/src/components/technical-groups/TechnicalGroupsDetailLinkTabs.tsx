import { EzAlert, EzButton, EzDoubleList } from '../ds';
import type {
  TechnicalGroupDetail,
  useTechnicalGroupMemberMutations,
  useTechnicalGroupOrganizationMutations,
  useTechnicalGroupServiceDeskMutations,
} from '../../hooks/useTechnicalGroups';
import type { SimpleRef, SimpleUser } from './TechnicalGroupsDetailQueries';
import type { TechnicalGroupsRunMutation } from './technicalGroupsCommon';

// Abas Equipe e Acessos do detalhe do grupo (issue 643). As consultas das listas e as
// mutações de vínculo ficam no detalhe, chamadas ao montar como antes; as abas recebem o
// resultado por props e calculam só o que está disponível para vincular. O alerta de erro
// dos usuários continua no detalhe, com o texto de antes, como um filho separado da lista
// da aba Equipe: assim a árvore e as condições avaliadas ficam as mesmas do original.

type MemberMutations = ReturnType<typeof useTechnicalGroupMemberMutations>;
type OrganizationMutations = ReturnType<
  typeof useTechnicalGroupOrganizationMutations
>;
type ServiceDeskMutations = ReturnType<
  typeof useTechnicalGroupServiceDeskMutations
>;

export function LoadErrorAlert({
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

export function TechnicalGroupsDetailTeamTab({
  group,
  allUsers,
  addMember,
  removeMember,
  run,
}: {
  group: TechnicalGroupDetail;
  allUsers: SimpleUser[] | undefined;
  addMember: MemberMutations['addMember'];
  removeMember: MemberMutations['removeMember'];
  run: TechnicalGroupsRunMutation;
}) {
  const memberIds = new Set(group.members.map((m) => m.id));
  const availableUsers = (allUsers ?? []).filter((u) => !memberIds.has(u.id));

  return (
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
      onRemove={(item) => run(removeMember, String(item.id), 'Membro removido')}
    />
  );
}

export function TechnicalGroupsDetailAccessTab({
  group,
  allOrganizations,
  isOrganizationsError,
  refetchOrganizations,
  allServiceDesks,
  isServiceDesksError,
  refetchServiceDesks,
  addOrganization,
  removeOrganization,
  addServiceDesk,
  removeServiceDesk,
  run,
}: {
  group: TechnicalGroupDetail;
  allOrganizations: SimpleRef[] | undefined;
  isOrganizationsError: boolean;
  refetchOrganizations: () => Promise<unknown>;
  allServiceDesks: SimpleRef[] | undefined;
  isServiceDesksError: boolean;
  refetchServiceDesks: () => Promise<unknown>;
  addOrganization: OrganizationMutations['addOrganization'];
  removeOrganization: OrganizationMutations['removeOrganization'];
  addServiceDesk: ServiceDeskMutations['addServiceDesk'];
  removeServiceDesk: ServiceDeskMutations['removeServiceDesk'];
  run: TechnicalGroupsRunMutation;
}) {
  const orgIds = new Set(group.organizationLinks.map((l) => l.organization.id));
  const availableOrganizations = (allOrganizations ?? []).filter(
    (o) => !orgIds.has(o.id),
  );

  const deskIds = new Set(group.serviceDeskLinks.map((l) => l.serviceDesk.id));
  const availableServiceDesks = (allServiceDesks ?? []).filter(
    (d) => !deskIds.has(d.id),
  );

  return (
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
  );
}
