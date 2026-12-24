// Barra da lista de senhas: busca, pasta aberta com editar e remover, total, Nova pasta e Nova senha
// (issue 664).
import { FolderPlus, KeyRound, Pencil, Search, Trash2 } from 'lucide-react';
import type { VaultCredential, VaultFolder } from '../../hooks/useVault';
import { EzButton, EzTextInput } from '../ds';
import {
  DANGER_ICON,
  type DeleteTarget,
  type VaultCredentialsMeta,
  type VaultCredentialsQuery,
} from './vaultPageCommon';

export function VaultCredentialsToolbar({
  searchInput,
  handleSearch,
  canEdit,
  selectedFolder,
  openFolderModal,
  askDelete,
  meta,
  credentialsQuery,
  openCredentialModal,
}: {
  searchInput: string;
  handleSearch: (value: string) => void;
  canEdit: boolean;
  selectedFolder: VaultFolder | undefined;
  openFolderModal: (next: { folder?: VaultFolder }) => void;
  askDelete: (target: DeleteTarget) => void;
  meta: VaultCredentialsMeta | undefined;
  credentialsQuery: Pick<VaultCredentialsQuery, 'isPlaceholderData'>;
  openCredentialModal: (next: { credential?: VaultCredential }) => void;
}) {
  return (
    <div className="vault-toolbar flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <EzTextInput
          type="search"
          aria-label="Buscar senha por nome"
          placeholder="Buscar senha..."
          value={searchInput}
          onChange={(e) => handleSearch(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
          className="min-w-0 w-full max-w-xs"
        />
        {canEdit && selectedFolder && (
          <div className="flex min-w-0 items-center gap-2 text-sm text-gray-600 [overflow-wrap:anywhere]">
            <span>
              Pasta: <strong>{selectedFolder.name}</strong>
            </span>
            <EzButton
              variant="tertiary"
              size="small"
              leftIcon={Pencil}
              title="Editar pasta"
              aria-label={`Editar pasta ${selectedFolder.name}`}
              onClick={() => openFolderModal({ folder: selectedFolder })}
            />
            <EzButton
              variant="tertiary"
              size="small"
              leftIcon={Trash2}
              title="Remover pasta"
              aria-label={`Remover pasta ${selectedFolder.name}`}
              className={DANGER_ICON}
              onClick={() =>
                askDelete({ kind: 'folder', folder: selectedFolder })
              }
            />
          </div>
        )}
      </div>
      <div className="vault-toolbar-actions flex min-w-0 flex-wrap items-center gap-3">
        {meta && !credentialsQuery.isPlaceholderData && (
          <span className="text-sm text-gray-600">
            {meta.total === 1 ? '1 senha' : `${meta.total} senhas`}
          </span>
        )}
        {canEdit && (
          <>
            <EzButton
              variant="secondary"
              label="Nova pasta"
              leftIcon={FolderPlus}
              onClick={() => openFolderModal({})}
            />
            <EzButton
              variant="primary"
              label="Nova senha"
              leftIcon={KeyRound}
              onClick={() => openCredentialModal({})}
            />
          </>
        )}
      </div>
    </div>
  );
}
