// Tipos da Central de Documentação, num arquivo próprio porque a página, o índice, a área de conteúdo
// e as seções os usam (issue 647, divisão da DocsPage sem mudar comportamento).
import type { ReactNode } from 'react';

export type SectionId =
  | 'conceitos'
  | 'tickets'
  | 'relatorios'
  | 'cofre'
  | 'contratos'
  | 'conhecimento'
  | 'faq'
  | 'api'
  | 'mcp';

export type Go = (id: SectionId) => void;

export interface DocSection {
  id: SectionId;
  /** Título do cabeçalho da seção. */
  title: string;
  /** Rótulo do item no índice. */
  navLabel: string;
  icon: ReactNode;
  body: (go: Go) => ReactNode;
}
