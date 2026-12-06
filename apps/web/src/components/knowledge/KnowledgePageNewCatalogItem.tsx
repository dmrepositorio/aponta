// Botão "+ Novo item de catálogo" e o mini formulário que ele abre (issue 662).
import { EzButton, EzCardItem, EzTextInput } from '../ds';
import type { KnowledgeNewCatalogItemState } from './useKnowledgeNewCatalogItem';

export function KnowledgePageNewCatalogItem({
  isNewCatalogItemFormOpen,
  setIsNewCatalogItemFormOpen,
  newCatalogItemName,
  setNewCatalogItemName,
  newCatalogItemDescription,
  setNewCatalogItemDescription,
  createCatalogItemMutation,
}: KnowledgeNewCatalogItemState) {
  return !isNewCatalogItemFormOpen ? (
    <EzButton
      type="button"
      variant="tertiary"
      size="small"
      className="self-start px-0"
      onClick={() => setIsNewCatalogItemFormOpen(true)}
    >
      + Novo item de catálogo
    </EzButton>
  ) : (
    <EzCardItem flat className="p-3 space-y-2 bg-gray-90/40">
      <EzTextInput
        id="new-catalog-item-name"
        label="Nome do item de catálogo"
        value={newCatalogItemName}
        onChange={(e) => setNewCatalogItemName(e.target.value)}
      />
      <EzTextInput
        id="new-catalog-item-description"
        label="Descrição (opcional)"
        value={newCatalogItemDescription}
        onChange={(e) => setNewCatalogItemDescription(e.target.value)}
      />
      <div className="flex gap-2">
        <EzButton
          type="button"
          size="small"
          disabled={
            !newCatalogItemName.trim() || createCatalogItemMutation.isPending
          }
          onClick={() => createCatalogItemMutation.mutate()}
        >
          Adicionar
        </EzButton>
        <EzButton
          type="button"
          variant="tertiary"
          size="small"
          onClick={() => setIsNewCatalogItemFormOpen(false)}
        >
          Cancelar
        </EzButton>
      </div>
    </EzCardItem>
  );
}
