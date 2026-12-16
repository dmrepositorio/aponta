import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { clearCommentDrafts } from '../lib/commentDraft';

export type Role =
  'CLIENT' | 'CLIENT_MASTER' | 'AGENT' | 'AGENT_MASTER' | 'ADMIN';

export interface AuthUser {
  sub: string;
  email: string;
  /**
   * @deprecated Lote 5b (issue 560): role tornou-se opcional no JWT.
   * Use useEffectivePermissions() ou authorKind para decisões de acesso.
   * Presente enquanto a API ainda emite o claim; ausente após a remoção futura.
   */
  role?: Role;
  organizationId?: string | null;
  /** Display name, only when the token carries a `name` claim. */
  name?: string;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  login: (token: string) => void;
  logout: () => void;
}

/**
 * Decodes the payload of a JWT without verifying its signature. Verification
 * happens server-side; this is only used to derive display/UI state (email,
 * role) from a token we already trust because we just received it from our
 * own API or loaded it from our own persisted storage.
 */
function decodeJwtPayload(token: string): AuthUser | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) {
      return null;
    }
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(normalized);
    const parsed = JSON.parse(decoded) as Partial<AuthUser>;
    // role tornou-se opcional (issue 560); só sub e email são obrigatórios.
    if (!parsed.sub || !parsed.email) {
      return null;
    }
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    return {
      sub: parsed.sub,
      email: parsed.email,
      ...(parsed.role && { role: parsed.role }),
      organizationId: parsed.organizationId ?? null,
      ...(name && { name }),
    };
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      login: (token: string) => {
        set({ token, user: decodeJwtPayload(token) });
      },
      logout: () => {
        clearCommentDrafts();
        set({ token: null, user: null });
      },
    }),
    {
      name: 'aponta-auth',
      partialize: (state) => ({ token: state.token }),
      onRehydrateStorage: () => (state) => {
        if (state?.token) {
          state.user = decodeJwtPayload(state.token);
        }
      },
    },
  ),
);
