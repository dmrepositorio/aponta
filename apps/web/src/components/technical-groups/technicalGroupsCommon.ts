import type { UseMutationResult } from '@tanstack/react-query';

// Tipos, textos e o formato de `run` usados por mais de uma parte da tela de grupos de
// atendentes. Ficam num arquivo sem componente para que as partes não importem do arquivo
// que as importa (issue 643).

export interface InfoDraft {
  name: string;
  description: string;
  dailyWorklogEmailEnabled: boolean;
  scheduleEnabled: boolean;
}

export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export const ACTION_ERROR_FALLBACK =
  'Não foi possível concluir a ação. Tente novamente.';

// Assinatura do `run` do detalhe, que as abas recebem por props.
export type TechnicalGroupsRunMutation = <V>(
  mutation: UseMutationResult<unknown, unknown, V>,
  variables: V,
  success: string,
) => void;
