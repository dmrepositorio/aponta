// Formulário inline de artigo: abre empurrando a lista (issue 662).
import type { RefObject } from 'react';
import {
  EzAlert,
  EzButton,
  EzCardItem,
  EzMultiSelect,
  EzRichText,
  EzTagInput,
  EzTextInput,
} from '../ds';
import { KnowledgeArticleAttachments } from './KnowledgeArticleAttachments';
import { KnowledgePageNewCatalogItem } from './KnowledgePageNewCatalogItem';
import { KnowledgePageVisibilityField } from './KnowledgePageVisibilityField';
import { knowledgeApiError } from './knowledgeApiError';
import type { KnowledgeArticleFormState } from './useKnowledgeArticleForm';
import type { KnowledgeArticleQueriesState } from './useKnowledgeArticleQueries';
import type { KnowledgeSharingSources } from './useKnowledgeSharingSources';

export function KnowledgePageArticleForm({
  formRef,
  saveMutation,
  titleRef,
  title,
  setTitle,
  content,
  setContent,
  formTags,
  setFormTags,
  knownTags,
  editingId,
  articles,
  visibility,
  setVisibility,
  setIsShareModalOpen,
  agentGroupIds,
  organizationIds,
  serviceCatalogItemIds,
  setServiceCatalogItemIds,
  catalogItemOptions,
  newCatalogItem,
  cancelForm,
}: Pick<
  KnowledgeArticleFormState,
  | 'saveMutation'
  | 'title'
  | 'setTitle'
  | 'content'
  | 'setContent'
  | 'formTags'
  | 'setFormTags'
  | 'editingId'
  | 'visibility'
  | 'setVisibility'
  | 'setIsShareModalOpen'
  | 'agentGroupIds'
  | 'organizationIds'
  | 'serviceCatalogItemIds'
  | 'setServiceCatalogItemIds'
  | 'newCatalogItem'
  | 'cancelForm'
> &
  Pick<KnowledgeArticleQueriesState, 'knownTags' | 'articles'> &
  Pick<KnowledgeSharingSources, 'catalogItemOptions'> & {
    formRef: RefObject<HTMLFormElement | null>;
    titleRef: RefObject<HTMLInputElement | null>;
  }) {
  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        saveMutation.mutate();
      }}
      className="mb-6"
    >
      <EzCardItem flat className="p-4 space-y-3">
        <EzTextInput
          ref={titleRef}
          id="article-title"
          label="Título"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <EzRichText
          value={content}
          onChange={setContent}
          label="Conteúdo"
          testId="article-content-editor"
        />
        <EzTagInput
          id="article-tags"
          label="Tags"
          tags={formTags}
          onChange={setFormTags}
          suggestions={knownTags}
          addOnBlur
          placeholder="Digite e pressione Enter. Ex: acesso, senha, rh"
        />
        {editingId && (
          <KnowledgeArticleAttachments
            articleId={editingId}
            attachments={
              articles?.find((a) => a.id === editingId)?.attachments ?? []
            }
            canManage
          />
        )}

        <KnowledgePageVisibilityField
          visibility={visibility}
          setVisibility={setVisibility}
          setIsShareModalOpen={setIsShareModalOpen}
          agentGroupIds={agentGroupIds}
          organizationIds={organizationIds}
        />

        <EzMultiSelect
          id="article-service-catalog-items"
          label="Catálogo de serviços"
          value={serviceCatalogItemIds}
          onChange={(values) => setServiceCatalogItemIds(values as string[])}
          options={catalogItemOptions}
          placeholder="Associar itens do catálogo de serviços..."
        />

        <KnowledgePageNewCatalogItem {...newCatalogItem} />

        {saveMutation.isError && (
          <EzAlert variant="error">
            Falha ao {editingId ? 'atualizar' : 'salvar'} o artigo.
            {(() => {
              const reason = knowledgeApiError(saveMutation.error, '');
              return reason ? ` ${reason}` : null;
            })()}
          </EzAlert>
        )}
        <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex gap-2 rounded-b-[inherit] border-t border-gray-200 bg-surface px-4 py-3">
          <EzButton type="submit" disabled={saveMutation.isPending}>
            {editingId ? 'Atualizar' : 'Salvar'}
          </EzButton>
          <EzButton type="button" variant="secondary" onClick={cancelForm}>
            Cancelar
          </EzButton>
        </div>
      </EzCardItem>
    </form>
  );
}
