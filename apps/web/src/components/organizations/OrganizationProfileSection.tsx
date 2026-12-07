import { EzButton, EzComboBox } from '../ds';
import type {
  Organization,
  OrganizationMutation,
  OrganizationProfileDraft,
} from './organizationsPageTypes';

interface OrganizationProfileSectionProps {
  profileDraft: OrganizationProfileDraft | null;
  setProfileDraft: (draft: OrganizationProfileDraft) => void;
  updateOrgMutation: OrganizationMutation<Partial<Organization>>;
}

export function OrganizationProfileSection({
  profileDraft,
  setProfileDraft,
  updateOrgMutation,
}: OrganizationProfileSectionProps) {
  return (
    <>
      <h4 className="text-sm font-semibold text-gray-900 pt-2">
        Perfil do Cliente
      </h4>
      {profileDraft && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <EzComboBox
              id="org-service-type"
              label="Tipo de Atendimento"
              value={profileDraft.serviceType}
              onChange={(e) =>
                setProfileDraft({
                  ...profileDraft,
                  serviceType: e.target.value,
                })
              }
            >
              <option value="">Sem dados</option>
              <option value="SUPORTE">Suporte</option>
              <option value="CONSULTORIA">Consultoria</option>
              <option value="DESENVOLVIMENTO">Desenvolvimento</option>
            </EzComboBox>
            <EzComboBox
              id="org-health-status"
              label="Saúde"
              value={profileDraft.healthStatus}
              onChange={(e) =>
                setProfileDraft({
                  ...profileDraft,
                  healthStatus: e.target.value,
                })
              }
            >
              <option value="">Sem dados</option>
              <option value="SAUDAVEL">Saudável</option>
              <option value="ATENCAO">Atenção</option>
              <option value="RISCO">Risco</option>
            </EzComboBox>
          </div>
          <div className="flex justify-end">
            <EzButton
              size="small"
              disabled={updateOrgMutation.isPending}
              onClick={() => updateOrgMutation.mutate(profileDraft)}
            >
              Salvar Perfil
            </EzButton>
          </div>
        </div>
      )}
    </>
  );
}
