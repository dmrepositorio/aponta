// Tiflux-parity: ordenação (A-Z/Z-A/última atualização) e alternador Lista/Grade (issue 662).
import { LayoutGrid, List as ListIcon } from 'lucide-react';
import { EzComboBox } from '../ds';
import { cn } from '../ds/utils';
import type { ArticleSort } from './knowledgePageCommon';
import { FOCUS_RING } from './knowledgeStyles';
import type { KnowledgeUrlState } from './useKnowledgeUrlState';

export function KnowledgePageListToolbar({
  sort,
  setSort,
  viewMode,
  setViewMode,
}: Pick<KnowledgeUrlState, 'sort' | 'setSort' | 'viewMode' | 'setViewMode'>) {
  return (
    <div className="flex items-center justify-between mb-4 gap-3">
      <div className="w-[220px]">
        <EzComboBox
          id="article-sort"
          aria-label="Ordenar por"
          value={sort}
          onChange={(e) => setSort(e.target.value as ArticleSort)}
        >
          <option value="updated_desc">Última atualização</option>
          <option value="title_asc">A - Z</option>
          <option value="title_desc">Z - A</option>
        </EzComboBox>
      </div>

      <div className="flex h-[var(--control-height-md)] shrink-0 items-center gap-1 rounded-control border border-gray-200 p-1">
        <button
          type="button"
          aria-label="Exibir em lista"
          aria-pressed={viewMode === 'list'}
          onClick={() => setViewMode('list')}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-md transition-colors',
            FOCUS_RING,
            viewMode === 'list'
              ? 'bg-brand-50 text-brand-700'
              : 'text-gray-500 hover:bg-gray-90',
          )}
        >
          <ListIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Exibir em grade"
          aria-pressed={viewMode === 'grid'}
          onClick={() => setViewMode('grid')}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-md transition-colors',
            FOCUS_RING,
            viewMode === 'grid'
              ? 'bg-brand-50 text-brand-700'
              : 'text-gray-500 hover:bg-gray-90',
          )}
        >
          <LayoutGrid className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
