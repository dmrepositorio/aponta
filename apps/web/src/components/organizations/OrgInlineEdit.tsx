import { createContext, useContext } from 'react';
import { EzTextEdit } from '../ds';
import type { EzTextEditProps } from '../ds/EzTextEdit';

/** ORG-15 (#517): estado de salvamento de cada célula editável da grade, por `${clienteId}:${campo}`. */
export type InlineCellState = Record<string, 'saving' | 'error'>;
export const InlineCellContext = createContext<InlineCellState>({});

/** Célula editável da grade que mostra "Salvando…" ou a falha na própria linha (lê o contexto sem remontar a célula). */
export function OrgInlineEdit({
  orgId,
  field,
  ...props
}: EzTextEditProps & { orgId: string; field: string }) {
  const state = useContext(InlineCellContext)[`${orgId}:${field}`];
  return (
    <EzTextEdit
      {...props}
      saving={state === 'saving'}
      error={state === 'error' ? 'Falha ao salvar' : undefined}
    />
  );
}
