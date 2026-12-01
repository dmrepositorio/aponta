import type { UseMutationResult } from '@tanstack/react-query';

// Tipos, textos e funções puras usados por mais de uma parte da tela de grupos de permissões.
// Ficam num arquivo sem componente para que as partes não importem do arquivo que as importa
// (issue 651, divisão da PermissionGroupsPage sem mudar comportamento).

export type DetailTab = 'info' | 'permissions' | 'links';

export type Notice = { variant: 'success' | 'error'; title: string };
export type Notify = (variant: Notice['variant'], title: string) => void;

export interface PendingRemoval {
  kind: 'user' | 'technical';
  id: string;
  name: string;
}

export const ACTION_ERROR_FALLBACK =
  'Não foi possível concluir a ação. Tente novamente.';
export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export function sameSet(a: Set<string>, b: Set<string>) {
  return a.size === b.size && [...a].every((key) => b.has(key));
}

// Rascunho da aba Informações, que a aba recebe por props.
export interface PermissionGroupsInfoDraft {
  name: string;
  description: string;
}

// Assinatura do `run` do detalhe, que a aba Vínculos recebe por props.
export type PermissionGroupsRunMutation = <V>(
  mutation: UseMutationResult<unknown, unknown, V>,
  variables: V,
  success: string,
) => Promise<void>;
