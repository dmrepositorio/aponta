// Busca e rolagem da Central de Documentação: funções puras que a página usa, fora dela para a página
// ficar só com estado e efeitos (issue 647, divisão da DocsPage sem mudar comportamento).
import { Children, isValidElement, type ReactNode } from 'react';
import type { SectionId } from './docsPageTypes';
import { SECTIONS } from './docsPageSections';
import { MCP_CONFIG, McpConfigBlock } from './DocsPageMcpConfigBlock';

export const SECTION_IDS = SECTIONS.map((section) => section.id);
export const isSectionId = (value: string): value is SectionId =>
  (SECTION_IDS as string[]).includes(value);

export const normalize = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Texto corrido de um nó React (o corpo de cada seção é JSX, então a busca lê as strings dele). */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    if (node.type === McpConfigBlock) return MCP_CONFIG;
    return Children.toArray(node.props.children).map(textOf).join(' ');
  }
  return '';
}

export const SEARCH_TEXT: Record<string, string> = Object.fromEntries(
  SECTIONS.map((section) => [
    section.id,
    normalize(
      `${section.title} ${section.navLabel} ${textOf(section.body(() => undefined))}`,
    ),
  ]),
);

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function scrollToSection(id: SectionId) {
  document.getElementById(id)?.scrollIntoView?.({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  });
}
