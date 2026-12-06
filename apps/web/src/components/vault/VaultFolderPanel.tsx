// Árvore de pastas do cofre, com o carregando e o erro dela (issue 664).
import type { ReactNode } from 'react';
import type { useVaultFolders } from '../../hooks/useVault';
import { EzAlert, EzCardItem, EzSpinner, EzTree, type EzTreeNode } from '../ds';
import { loadErrorMessage } from './vaultPageCommon';

export function VaultFolderPanel({
  treeNodes,
  selectedFolderId,
  handleSelectFolder,
  foldersQuery,
  retryButton,
}: {
  treeNodes: EzTreeNode[];
  selectedFolderId: string;
  handleSelectFolder: (node: EzTreeNode) => void;
  foldersQuery: ReturnType<typeof useVaultFolders>;
  retryButton: (refetch: () => unknown) => ReactNode;
}) {
  return (
    <EzCardItem flat className="p-3">
      <EzTree
        nodes={treeNodes}
        selectedId={selectedFolderId}
        onSelect={handleSelectFolder}
        defaultExpandedIds={[]}
      />
      {foldersQuery.isLoading && (
        <div className="flex justify-center p-4">
          <EzSpinner label="Carregando pastas..." />
        </div>
      )}
      {foldersQuery.isError && (
        <EzAlert
          variant="error"
          className="mt-3"
          action={retryButton(foldersQuery.refetch)}
        >
          {loadErrorMessage(foldersQuery.error, 'pastas')}
        </EzAlert>
      )}
    </EzCardItem>
  );
}
