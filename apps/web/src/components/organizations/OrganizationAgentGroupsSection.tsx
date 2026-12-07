import type {
  FieldErrors,
  UseFormHandleSubmit,
  UseFormRegister,
} from 'react-hook-form';
import { Trash2 } from 'lucide-react';
import { EzButton, EzMultiSelect, EzTextInput } from '../ds';
import type { AgentGroupFormValues } from './organizationFormSchemas';
import type {
  OrganizationDetail,
  PendingConfirm,
  OrganizationMutation,
} from './organizationsPageTypes';

interface OrganizationAgentGroupsSectionProps {
  orgDetail: OrganizationDetail;
  userOptions: { label: string; value: string }[];
  newGroupMemberIds: (string | number)[];
  setNewGroupMemberIds: (memberIds: (string | number)[]) => void;
  registerAgentGroup: UseFormRegister<AgentGroupFormValues>;
  handleAgentGroupSubmit: UseFormHandleSubmit<AgentGroupFormValues>;
  agentGroupErrors: FieldErrors<AgentGroupFormValues>;
  createAgentGroupMutation: OrganizationMutation<AgentGroupFormValues>;
  removeAgentGroupMutation: OrganizationMutation<string>;
  setPendingConfirm: (confirm: PendingConfirm) => void;
}

export function OrganizationAgentGroupsSection({
  orgDetail,
  userOptions,
  newGroupMemberIds,
  setNewGroupMemberIds,
  registerAgentGroup,
  handleAgentGroupSubmit,
  agentGroupErrors,
  createAgentGroupMutation,
  removeAgentGroupMutation,
  setPendingConfirm,
}: OrganizationAgentGroupsSectionProps) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-gray-900 mb-2">
        Grupos de atendentes do cliente
      </h4>
      <ul className="divide-y divide-gray-100 border border-gray-200 rounded-[12px]">
        {(orgDetail.agentGroups ?? []).map((group) => (
          <li
            key={group.id}
            className="flex justify-between items-start px-3 py-2 text-sm"
          >
            <div>
              <div className="text-gray-900 font-medium">{group.name}</div>
              <div className="text-gray-500">
                {group.members.map((m) => m.name).join(', ') ||
                  'Sem atendentes'}
              </div>
            </div>
            <EzButton
              variant="tertiary"
              size="x-small"
              aria-label={`Remover grupo de atendentes ${group.name}`}
              onClick={() =>
                setPendingConfirm({
                  title: 'Remover grupo de atendentes?',
                  message: `O grupo ${group.name} será removido do cadastro do cliente.`,
                  variant: 'danger',
                  onConfirm: () => removeAgentGroupMutation.mutate(group.id),
                })
              }
              disabled={removeAgentGroupMutation.isPending}
              className="text-red-600 hover:text-red-700"
            >
              <Trash2 size={14} />
            </EzButton>
          </li>
        ))}
        {(orgDetail.agentGroups ?? []).length === 0 && (
          <li className="px-3 py-3 text-sm text-gray-500">
            Nenhum grupo de atendentes cadastrado.
          </li>
        )}
      </ul>
      <form
        onSubmit={handleAgentGroupSubmit((values) =>
          createAgentGroupMutation.mutate(values),
        )}
        noValidate
        className="grid grid-cols-1 gap-3 p-3 bg-gray-90 rounded-[12px] border border-gray-200 mt-2"
      >
        <EzTextInput
          id="agent-group-name"
          label="Nome do grupo"
          hasError={!!agentGroupErrors.name}
          message={agentGroupErrors.name?.message}
          {...registerAgentGroup('name')}
        />
        <EzMultiSelect
          id="agent-group-members"
          label="Atendentes"
          value={newGroupMemberIds}
          onChange={setNewGroupMemberIds}
          options={userOptions}
        />
        <div className="flex justify-end">
          <EzButton
            type="submit"
            size="small"
            disabled={createAgentGroupMutation.isPending}
          >
            Adicionar grupo de atendentes
          </EzButton>
        </div>
      </form>
    </div>
  );
}
