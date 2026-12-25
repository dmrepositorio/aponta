import { OrganizationAddressesSection } from './OrganizationAddressesSection';
import { OrganizationContactsSection } from './OrganizationContactsSection';
import { OrganizationGeneralForm } from './OrganizationGeneralForm';
import { OrganizationProfileSection } from './OrganizationProfileSection';
import type {
  OrganizationDetail,
  PendingConfirm,
} from './organizationsPageTypes';
import type { useOrganizationDetailPanel } from './useOrganizationDetailPanel';
import type { useOrganizationForms } from './useOrganizationForms';

interface OrganizationDetailGeneralTabProps {
  orgDetail: OrganizationDetail;
  detailPanel: ReturnType<typeof useOrganizationDetailPanel>;
  organizationForms: ReturnType<typeof useOrganizationForms>;
  setPendingConfirm: (confirm: PendingConfirm) => void;
}

export function OrganizationDetailGeneralTab({
  orgDetail,
  detailPanel,
  organizationForms,
  setPendingConfirm,
}: OrganizationDetailGeneralTabProps) {
  const {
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
    profileDraft,
    setProfileDraft,
    updateOrgMutation,
    addAddressMutation,
    removeAddressMutation,
    addContactMutation,
    removeContactMutation,
  } = detailPanel;
  const {
    registerAddress,
    handleAddressSubmit,
    addressErrors,
    registerContact,
    handleContactSubmit,
    contactErrors,
  } = organizationForms;

  return (
    <div className="space-y-4">
      <OrganizationGeneralForm
        acronymValue={detailPanel.generalDraft?.acronym ?? ''}
        legalNameValue={legalNameValue}
        nameValue={nameValue}
        setGeneralDraft={setGeneralDraft}
        generalErrors={generalErrors}
        setGeneralErrors={setGeneralErrors}
        generalSaveError={generalSaveError}
        setGeneralSaveError={setGeneralSaveError}
        generalDirty={generalDirty}
        saveGeneral={saveGeneral}
        saveGeneralMutation={saveGeneralMutation}
      />
      <OrganizationProfileSection
        profileDraft={profileDraft}
        setProfileDraft={setProfileDraft}
        updateOrgMutation={updateOrgMutation}
      />
      <OrganizationAddressesSection
        orgDetail={orgDetail}
        registerAddress={registerAddress}
        handleAddressSubmit={handleAddressSubmit}
        addressErrors={addressErrors}
        addAddressMutation={addAddressMutation}
        removeAddressMutation={removeAddressMutation}
        setPendingConfirm={setPendingConfirm}
      />
      <OrganizationContactsSection
        orgDetail={orgDetail}
        registerContact={registerContact}
        handleContactSubmit={handleContactSubmit}
        contactErrors={contactErrors}
        addContactMutation={addContactMutation}
        removeContactMutation={removeContactMutation}
        setPendingConfirm={setPendingConfirm}
      />
    </div>
  );
}
