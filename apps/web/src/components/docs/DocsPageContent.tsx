// Área de conteúdo da Central de Documentação (seletor de seção no celular, busca e seções). Só recebe
// props: a busca e a seção ativa ficam na página, que também as usa no índice e nos efeitos de rolagem
// (issue 647, divisão da DocsPage sem mudar comportamento).
import type { Dispatch, SetStateAction } from 'react';
import { Search } from 'lucide-react';
import { EzButton, EzSelect, EzTextInput } from '../ds';
import { EzEmptyCard } from '../ds/EzEmptyCard';
import type { DocSection, Go, SectionId } from './docsPageTypes';

export function DocsPageContent({
  visible,
  activeVisible,
  go,
  query,
  setQuery,
}: {
  visible: DocSection[];
  activeVisible: SectionId | undefined;
  go: Go;
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
}) {
  return (
    <div className="min-w-0 flex-1 pb-16">
      <div className="mb-6 space-y-3">
        <div className="sticky top-0 z-10 bg-gray-80 pb-1 lg:hidden">
          {visible.length > 0 && (
            <EzSelect
              variant="compact"
              label="Seção da documentação"
              value={activeVisible}
              onChange={(event) => go(event.target.value as SectionId)}
            >
              {visible.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.navLabel}
                </option>
              ))}
            </EzSelect>
          )}
        </div>
        <EzTextInput
          type="search"
          size="slim"
          aria-label="Buscar na documentação"
          placeholder="Buscar na documentação"
          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {visible.length === 0 ? (
        <EzEmptyCard
          icon={Search}
          title="Nenhuma seção encontrada"
          description="Tente outro termo, como “token” ou “contrato”."
          action={
            <EzButton
              variant="secondary"
              size="small"
              label="Limpar busca"
              onClick={() => setQuery('')}
            />
          }
        />
      ) : (
        visible.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="mb-10 scroll-mt-4"
          >
            <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight mb-3">
              {section.icon}
              {section.title}
            </h2>
            <div className="max-w-none text-[15px] leading-relaxed text-gray-900 space-y-3">
              {section.body(go)}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
