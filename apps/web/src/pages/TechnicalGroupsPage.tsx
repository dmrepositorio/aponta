import { useEffect, useState } from 'react';
import {
  EzCardItem,
  EzDialog,
  EzPageHeader,
  EzPageLayout,
  EzToast,
} from '../components/ds';
import { useTechnicalGroups } from '../hooks/useTechnicalGroups';
import { TechnicalGroupsCreateModal } from '../components/technical-groups/TechnicalGroupsCreateModal';
import { TechnicalGroupsDetail } from '../components/technical-groups/TechnicalGroupsDetail';
import { TechnicalGroupsList } from '../components/technical-groups/TechnicalGroupsList';

// A página guarda o estado que coordena as partes: o grupo aberto, a busca, o modal de
// criação, o aviso, o rascunho sujo do detalhe e o diálogo de descarte. A lista, o detalhe e
// o modal ficam em components/technical-groups (issue 643).

const TOAST_MS = 4000;
// Busca por nome sem caixa e sem acento.
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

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
          <TechnicalGroupsDetail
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
        <TechnicalGroupsList
          groups={groups}
          isLoading={isLoading}
          isError={isError}
          refetch={refetch}
          query={query}
          setQuery={setQuery}
          visibleGroups={visibleGroups}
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
        <TechnicalGroupsCreateModal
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
