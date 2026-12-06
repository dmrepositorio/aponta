// Filtro por tag da pasta aberta e os filtros ativos (issue 662).
import { Check } from 'lucide-react';
import { EzTag } from '../ds';
import { cn } from '../ds/utils';
import { FOCUS_RING } from './knowledgeStyles';

interface KnowledgePageTagProps {
  selectedTags: string[];
  toggleTag: (t: string) => void;
}

export function KnowledgePageTagCloud({
  knownTags,
  selectedTags,
  toggleTag,
}: KnowledgePageTagProps & { knownTags: string[] }) {
  return (
    <div
      role="group"
      aria-label="Filtrar por tag"
      className="mb-4 flex max-h-24 flex-wrap gap-2 overflow-y-auto"
    >
      {knownTags.map((t) => {
        const active = selectedTags.includes(t);
        return (
          <button
            key={t}
            type="button"
            onClick={() => toggleTag(t)}
            aria-pressed={active}
            className={cn('rounded-full', FOCUS_RING)}
          >
            <EzTag
              label={t}
              variant={active ? 'ocean' : 'gray'}
              leftIcon={
                active ? (
                  <Check className="h-3 w-3" aria-hidden="true" />
                ) : undefined
              }
            />
          </button>
        );
      })}
    </div>
  );
}

export function KnowledgePageActiveTags({
  selectedTags,
  toggleTag,
}: KnowledgePageTagProps) {
  return (
    <div
      data-testid="knowledge-active-filters"
      className="mb-4 flex flex-wrap items-center gap-2"
    >
      {selectedTags.map((t) => (
        <EzTag
          key={t}
          label={`Tag: ${t}`}
          variant="ocean"
          className="whitespace-nowrap"
          rightIcon={
            <button
              type="button"
              onClick={() => toggleTag(t)}
              aria-label={`Remover filtro de tag ${t}`}
              className={cn(
                'inline-flex h-6 w-6 items-center justify-center rounded-full font-bold hover:bg-black/10',
                FOCUS_RING,
              )}
            >
              &times;
            </button>
          }
        />
      ))}
    </div>
  );
}
