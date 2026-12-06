// Constantes, tipos e mensagens do Cofre de Senhas usados por mais de uma parte (issue 664).
import { apiErrorStatus } from '../../hooks/useUsers';
import type {
  useVaultCredentials,
  VaultCredential,
  VaultFolder,
} from '../../hooks/useVault';

export const ROOT_FOLDER_ID = 'root';
export const SEARCH_DEBOUNCE_MS = 300;
export const PAGE_SIZE = 10;
export const REVEAL_TTL_MS = 30_000;
export const FEEDBACK_TTL_MS = 4_000;
export const DANGER_ICON = 'text-red-600 hover:text-red-800';

export type SecretField = 'username' | 'password';
export type Feedback = { kind: 'success' | 'error'; text: string };
export type DeleteTarget =
  | { kind: 'credential'; credential: VaultCredential }
  | { kind: 'folder'; folder: VaultFolder };

export const SECRET_FIELDS: Record<
  SecretField,
  {
    noun: string;
    copied: string;
    copyError: string;
    revealError: string;
    revealed: string;
    hidden: string;
  }
> = {
  username: {
    noun: 'usuário',
    copied: 'Usuário copiado',
    copyError: 'Não foi possível copiar o usuário.',
    revealError: 'Não foi possível revelar o usuário.',
    revealed: `Usuário revelado por ${REVEAL_TTL_MS / 1000} s`,
    hidden: 'Usuário ocultado',
  },
  password: {
    noun: 'senha',
    copied: 'Senha copiada',
    copyError: 'Não foi possível copiar a senha.',
    revealError: 'Não foi possível revelar a senha.',
    revealed: `Senha revelada por ${REVEAL_TTL_MS / 1000} s`,
    hidden: 'Senha ocultada',
  },
};

// A 403 is a permission problem, anything else is treated as a failed request; the server text is never shown.
export function loadErrorMessage(error: unknown, what: 'pastas' | 'senhas') {
  return apiErrorStatus(error) === 403
    ? `Acesso negado: você não tem permissão para ver as ${what} deste cofre.`
    : `Não foi possível carregar as ${what}. Verifique sua conexão e tente novamente.`;
}

export type VaultCredentialsQuery = ReturnType<typeof useVaultCredentials>;
export type VaultCredentialsMeta = NonNullable<
  VaultCredentialsQuery['data']
>['meta'];
