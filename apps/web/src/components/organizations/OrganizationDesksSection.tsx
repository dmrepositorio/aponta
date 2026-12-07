import { EzButton, EzComboBox } from '../ds';
import type {
  OrganizationDetail,
  ServiceDeskRef,
  OrganizationMutation,
} from './organizationsPageTypes';

interface OrganizationDesksSectionProps {
  orgDetail: OrganizationDetail;
  availableDesksToLink: ServiceDeskRef[];
  linkDeskId: string;
  setLinkDeskId: (deskId: string) => void;
  linkDeskMutation: OrganizationMutation<string>;
  unlinkDeskMutation: OrganizationMutation<string>;
}

export function OrganizationDesksSection({
  orgDetail,
  availableDesksToLink,
  linkDeskId,
  setLinkDeskId,
  linkDeskMutation,
  unlinkDeskMutation,
}: OrganizationDesksSectionProps) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-gray-900 mb-2">
        Mesas (Mesa↔Cliente é N:N)
      </h4>
      <ul className="divide-y divide-gray-100 border border-gray-200 rounded-[12px]">
        {(orgDetail.serviceDesks ?? []).map((desk) => (
          <li
            key={desk.id}
            className="flex justify-between items-center px-3 py-2 text-sm"
          >
            <span className="text-gray-900">{desk.name}</span>
            <EzButton
              variant="tertiary"
              size="x-small"
              onClick={() => unlinkDeskMutation.mutate(desk.id)}
              disabled={unlinkDeskMutation.isPending}
              className="text-red-600 hover:text-red-700"
            >
              Desvincular
            </EzButton>
          </li>
        ))}
        {(orgDetail.serviceDesks ?? []).length === 0 && (
          <li className="px-3 py-3 text-sm text-gray-500">
            Nenhuma mesa vinculada.
          </li>
        )}
      </ul>
      <div className="flex items-end gap-2 mt-2">
        <div className="flex-1">
          <EzComboBox
            id="link-desk"
            label="Adicionar mesa de serviço"
            value={linkDeskId}
            onChange={(e) => setLinkDeskId(e.target.value)}
          >
            <option value="">Selecione uma mesa…</option>
            {availableDesksToLink.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </EzComboBox>
        </div>
        <EzButton
          size="small"
          disabled={!linkDeskId || linkDeskMutation.isPending}
          onClick={() => linkDeskId && linkDeskMutation.mutate(linkDeskId)}
        >
          Vincular
        </EzButton>
      </div>
    </div>
  );
}
