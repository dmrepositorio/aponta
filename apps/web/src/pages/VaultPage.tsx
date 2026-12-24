import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiErrorMessage } from '../hooks/useUsers';
import { ShieldCheck } from 'lucide-react';
import {
  useVaultFolders,
  useVaultCredentials,
  useVaultMutations,
  useRevealCredential,
  VaultCredential,
  VaultFolder,
  CredentialInput,
} from '../hooks/useVault';
import {
  canViewVaultAudit,
  useEffectivePermissions,
  useHasPermission,
} from '../hooks/usePermissions';
import {
  EzButton,
  EzCardItem,
  EzPageHeader,
  EzPageLayout,
  EzPagination,
  EzTreeNode,
} from '../components/ds';
import { useVaultSecretReveal } from '../components/vault/useVaultSecretReveal';
import {
  PAGE_SIZE,
  ROOT_FOLDER_ID,
  SEARCH_DEBOUNCE_MS,
  type DeleteTarget,
} from '../components/vault/vaultPageCommon';
import { VaultCredentialModal } from '../components/vault/VaultCredentialModal';
import { VaultCredentialsArea } from '../components/vault/VaultCredentialsArea';
import { VaultCredentialsTable } from '../components/vault/VaultCredentialsTable';
import { VaultCredentialsToolbar } from '../components/vault/VaultCredentialsToolbar';
import { VaultDeleteDialog } from '../components/vault/VaultDeleteDialog';
import { VaultFeedbackArea } from '../components/vault/VaultFeedbackArea';
import { VaultFolderModal } from '../components/vault/VaultFolderModal';
import { VaultFolderPanel } from '../components/vault/VaultFolderPanel';

// Issue 664: a página coordena a busca, a pasta, a paginação, os modais, o salvar e o excluir. O
// estado dos segredos revelados está em `useVaultSecretReveal`, chamado logo depois das consultas
// para os efeitos ficarem na mesma ordem; as partes visuais só recebem props.
export function VaultPage() {
  const navigate = useNavigate();
  // #556 Lote 4c: com a flag ligada, usa MANAGE_PASSWORD_VAULT; sem flag usa role (retrocompatível).
  const { data: permissions } = useEffectivePermissions();
  const canEdit = useHasPermission('MANAGE_PASSWORD_VAULT');

  const [selectedFolderId, setSelectedFolderId] =
    useState<string>(ROOT_FOLDER_ID);
  // `searchInput` é o que está digitado; `search` é o termo aplicado à consulta, depois do debounce.
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [page, setPage] = useState(1);
  const [folderModal, setFolderModal] = useState<{
    folder?: VaultFolder;
  } | null>(null);
  const [credentialModal, setCredentialModal] = useState<{
    credential?: VaultCredential;
  } | null>(null);
  // Identifies the open modal: a save that answers after the modal was closed must not touch the next one.
  const modalIdRef = useRef(0);
  const [modalId, setModalId] = useState(0);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const foldersQuery = useVaultFolders();
  const credentialsQuery = useVaultCredentials({
    folderId: selectedFolderId,
    search: search || undefined,
    page,
    limit: PAGE_SIZE,
  });
  const {
    createFolderMutation,
    updateFolderMutation,
    removeFolderMutation,
    createCredentialMutation,
    updateCredentialMutation,
    removeCredentialMutation,
  } = useVaultMutations();
  const revealMutation = useRevealCredential();

  const foldersData = foldersQuery.data;
  const folders = useMemo<VaultFolder[]>(
    () => foldersData ?? [],
    [foldersData],
  );

  const treeNodes = useMemo<EzTreeNode[]>(
    () => [
      { id: ROOT_FOLDER_ID, label: 'Raiz do cofre' },
      ...folders.map((folder) => ({
        id: folder.id,
        label: `${folder.name} (${folder.credentialCount})`,
      })),
    ],
    [folders],
  );

  const selectedFolder = folders.find((f) => f.id === selectedFolderId);

  const {
    revealed,
    pending,
    feedback,
    announcement,
    expiresAt,
    now,
    copiedKey,
    showFeedback,
    hideAllFields,
    handleCopy,
    handleCopyUrl,
    handleToggleReveal,
  } = useVaultSecretReveal({ searchTimer, revealMutation });

  const handleSelectFolder = (node: EzTreeNode) => {
    setSelectedFolderId(String(node.id));
    setPage(1);
    hideAllFields();
  };

  // Os segredos revelados somem a cada tecla; só a consulta espera o debounce. Limpar aplica na hora.
  const handleSearch = (value: string) => {
    setSearchInput(value);
    hideAllFields();
    clearTimeout(searchTimer.current);
    const apply = () => {
      setSearch(value);
      setPage(1);
    };
    if (value === '') apply();
    else searchTimer.current = setTimeout(apply, SEARCH_DEBOUNCE_MS);
  };

  const handleChangePage = (next: number) => {
    setPage(next);
    hideAllFields();
  };

  const startModalSession = () => {
    modalIdRef.current += 1;
    setModalId(modalIdRef.current);
    setModalError(null);
  };
  const openFolderModal = (next: { folder?: VaultFolder }) => {
    startModalSession();
    setFolderModal(next);
  };
  const openCredentialModal = (next: { credential?: VaultCredential }) => {
    startModalSession();
    setCredentialModal(next);
  };
  const closeModals = () => {
    startModalSession();
    setFolderModal(null);
    setCredentialModal(null);
  };

  // The modal closes only when the API answers; a refusal keeps it open with what was typed.
  const runSave = async (
    action: () => Promise<unknown>,
    fallbackMessage: string,
  ) => {
    if (savingId === modalId) return;
    const id = modalIdRef.current;
    showFeedback(null);
    setModalError(null);
    setSavingId(id);
    try {
      await action();
      hideAllFields();
      if (id === modalIdRef.current) closeModals();
    } catch (error) {
      const message = apiErrorMessage(error, fallbackMessage);
      if (id === modalIdRef.current) setModalError(message);
      else showFeedback({ kind: 'error', text: message });
    } finally {
      setSavingId((current) => (current === id ? null : current));
    }
  };

  const handleSaveFolder = (name: string) => {
    const folder = folderModal?.folder;
    void runSave(
      () =>
        folder
          ? updateFolderMutation.mutateAsync({ id: folder.id, name })
          : createFolderMutation.mutateAsync(name),
      'Não foi possível salvar a pasta. Tente novamente.',
    );
  };

  const handleSaveCredential = (dto: Partial<CredentialInput>) => {
    const credential = credentialModal?.credential;
    void runSave(
      () =>
        credential
          ? updateCredentialMutation.mutateAsync({ id: credential.id, ...dto })
          : createCredentialMutation.mutateAsync(dto as CredentialInput),
      'Não foi possível salvar a senha. Tente novamente.',
    );
  };

  const askDelete = (target: DeleteTarget) => {
    setDeleteError(null);
    setDeleteTarget(target);
  };

  const cancelDelete = () => {
    if (!deleting) setDeleteTarget(null);
  };

  // The dialog closes only when the API confirms; a refusal stays visible inside it.
  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === 'credential') {
        hideAllFields();
        await removeCredentialMutation.mutateAsync(deleteTarget.credential.id);
      } else {
        await removeFolderMutation.mutateAsync(deleteTarget.folder.id);
        hideAllFields();
        if (selectedFolderId === deleteTarget.folder.id)
          setSelectedFolderId(ROOT_FOLDER_ID);
      }
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(
        apiErrorMessage(
          error,
          deleteTarget.kind === 'credential'
            ? 'Não foi possível excluir a senha. Tente novamente.'
            : 'Não foi possível remover a pasta. Tente novamente.',
        ),
      );
    } finally {
      setDeleting(false);
    }
  };

  // Each region (tree, list) loads, fails and retries on its own; the header, tree and search stay on screen.
  const credentials = credentialsQuery.data?.data ?? [];
  const meta = credentialsQuery.isError
    ? undefined
    : credentialsQuery.data?.meta;
  const retryButton = (refetch: () => unknown) => (
    <EzButton
      variant="secondary"
      size="small"
      label="Tentar de novo"
      onClick={() => void refetch()}
    />
  );

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title="Cofre de Senhas"
          actions={
            canViewVaultAudit(permissions) && (
              <EzButton
                variant="secondary"
                label="Auditoria"
                leftIcon={ShieldCheck}
                onClick={() =>
                  navigate('/vault/audit', { state: { fromVault: true } })
                }
              />
            )
          }
        />
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
          <VaultFolderPanel
            treeNodes={treeNodes}
            selectedFolderId={selectedFolderId}
            handleSelectFolder={handleSelectFolder}
            foldersQuery={foldersQuery}
            retryButton={retryButton}
          />

          <EzCardItem flat className="overflow-hidden">
            <VaultCredentialsToolbar
              searchInput={searchInput}
              handleSearch={handleSearch}
              canEdit={canEdit}
              selectedFolder={selectedFolder}
              openFolderModal={openFolderModal}
              askDelete={askDelete}
              meta={meta}
              credentialsQuery={credentialsQuery}
              openCredentialModal={openCredentialModal}
            />

            <VaultFeedbackArea
              announcement={announcement}
              feedback={feedback}
              showFeedback={showFeedback}
            />

            <VaultCredentialsArea
              credentialsQuery={credentialsQuery}
              retryButton={retryButton}
              credentials={credentials}
              search={search}
              handleSearch={handleSearch}
            >
              <VaultCredentialsTable
                credentials={credentials}
                canEdit={canEdit}
                revealed={revealed}
                expiresAt={expiresAt}
                now={now}
                pending={pending}
                copiedKey={copiedKey}
                handleToggleReveal={handleToggleReveal}
                handleCopy={handleCopy}
                handleCopyUrl={handleCopyUrl}
                openCredentialModal={openCredentialModal}
                askDelete={askDelete}
              />
            </VaultCredentialsArea>

            {meta && meta.totalPages > 1 && (
              <div className="flex justify-end border-t border-gray-100 px-4 py-3">
                <EzPagination
                  currentPage={meta.page}
                  totalPages={meta.totalPages}
                  totalItems={meta.total}
                  pageSize={meta.limit}
                  onChange={handleChangePage}
                />
              </div>
            )}
          </EzCardItem>
        </div>

        <VaultDeleteDialog
          deleteTarget={deleteTarget}
          deleting={deleting}
          confirmDelete={confirmDelete}
          cancelDelete={cancelDelete}
          deleteError={deleteError}
        />

        {folderModal && (
          <VaultFolderModal
            initialName={folderModal.folder?.name ?? ''}
            saving={savingId === modalId}
            error={modalError}
            onSave={handleSaveFolder}
            onClose={closeModals}
          />
        )}

        {credentialModal && (
          <VaultCredentialModal
            credential={credentialModal.credential}
            folders={folders}
            defaultFolderId={selectedFolderId}
            saving={savingId === modalId}
            error={modalError}
            onSave={handleSaveCredential}
            onClose={closeModals}
          />
        )}
      </div>
    </EzPageLayout>
  );
}
