// Link interno entre seções da Central de Documentação, usado pelo conteúdo das seções
// (issue 647, divisão da DocsPage sem mudar comportamento).
import type { MouseEvent, ReactNode } from 'react';
import type { Go, SectionId } from './docsPageTypes';

/** Link interno de uma seção: um único scroll (o salto nativo do `#id` é cancelado). */
export function DocLink({
  to,
  go,
  children,
}: {
  to: SectionId;
  go: Go;
  children: ReactNode;
}) {
  return (
    <a
      href={`#${to}`}
      onClick={(event: MouseEvent) => {
        event.preventDefault();
        go(to);
      }}
      className="text-brand-600 underline cursor-pointer"
    >
      {children}
    </a>
  );
}
