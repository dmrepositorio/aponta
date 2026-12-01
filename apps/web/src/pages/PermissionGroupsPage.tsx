import { useEffect, useState } from 'react';
import {
  EzCardItem,
  EzDialog,
  EzPageHeader,
  EzPageLayout,
  EzToast,
} from '../components/ds';
import { usePermissionGroups } from '../hooks/usePermissionGroups';
import type {
  Notice,
  Notify,
} from '../components/permission-groups/permissionGroupsCommon';
import { PermissionGroupsCreateModal } from '../components/permission-groups/PermissionGroupsCreateModal';
import { PermissionGroupsDetail } from '../components/permission-groups/PermissionGroupsDetail';
import { PermissionGroupsList } from '../components/permission-groups/PermissionGroupsList';

const TOAST_MS = 4000;

// A página guarda o que coordena as partes: o grupo aberto, o modal de criação, o aviso, o
// rascunho sujo do detalhe e o diálogo de descarte. A lista, o detalhe e o modal ficam em
// components/permission-groups e só recebem props (issue 651).
export function PermissionGroupsPage() {
  const { data: groups, isLoading } = usePermissionGroups();
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [detailDirty, setDetailDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const notify: Notify = (variant, title) => setNotice({ variant, title });
  const leaveDetail = () => {
    setDiscardOpen(false);
    setDetailDirty(false);
    setSelectedGroupId(null);
  };
  const requestBack = () =>
    detailDirty ? setDiscardOpen(true) : leaveDetail();

  // Sucesso some sozinho; erro fica até ser fechado.
  useEffect(() => {
    if (notice?.variant !== 'success') return;
    const timer = setTimeout(() => setNotice(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title="Grupos de permissões"
          showBackButton={!!selectedGroupId}
          onBack={requestBack}
        />
      }
    >
      {selectedGroupId ? (
        <EzCardItem flat className="p-0">
          <PermissionGroupsDetail
            groupId={selectedGroupId}
            onNotify={notify}
            onDeleted={() => {
              notify('success', 'Grupo excluído');
              leaveDetail();
            }}
            onDirtyChange={setDetailDirty}
          />
        </EzCardItem>
      ) : (
        <PermissionGroupsList
          groups={groups}
          isLoading={isLoading}
          setSelectedGroupId={setSelectedGroupId}
          setIsCreateOpen={setIsCreateOpen}
        />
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
        <PermissionGroupsCreateModal onClose={() => setIsCreateOpen(false)} />
      )}

      {notice && (
        <div className="pointer-events-none fixed right-4 top-4 z-40 w-[calc(100%-2rem)] max-w-sm">
          <EzToast
            variant={notice.variant}
            title={notice.title}
            onClose={() => setNotice(null)}
          />
        </div>
      )}
    </EzPageLayout>
  );
}

export default PermissionGroupsPage;
