import { create } from 'zustand';
import { useAuthStore } from './authStore';
import { api } from '../lib/api';
import {
  DEFAULT_THEME,
  ThemePreference,
  applyTheme,
  isThemePreference,
  readStoredTheme,
  storeTheme,
} from '../lib/theme';

const APPEARANCE_URL = '/me/screen-preferences/appearance';

interface ThemeState {
  preference: ThemePreference;
  /** Troca na hora (AC-01) e grava na conta em seguida (AC-02). */
  setPreference: (preference: ThemePreference) => Promise<void>;
  /** Ao entrar: a conta manda. Sem preferência gravada vale o padrão Claro, não o do usuário anterior do navegador. */
  loadFromServer: () => Promise<void>;
  /** Reaplica o tema "Sistema" quando o computador muda de claro para escuro. */
  refreshSystem: () => void;
}

const adopt = (preference: ThemePreference) => {
  storeTheme(preference);
  applyTheme(preference);
  return preference;
};

// Uma troca local ou nova sessão torna obsoleta a leitura anterior.
let revision = 0;
let pendingSave: { session: string | null; done: Promise<void> } | undefined;

async function savePreference(
  preference: ThemePreference,
  session: string | null,
) {
  const previous = pendingSave;
  if (previous && previous.session === session) await previous.done;
  if (session !== useAuthStore.getState().token) return;
  try {
    await api.put(APPEARANCE_URL, { theme: preference });
  } catch {
    // Sem rede, a escolha continua valendo neste navegador.
  }
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: readStoredTheme(),

  async setPreference(preference) {
    revision++;
    set({ preference: adopt(preference) });
    // A tela muda imediatamente, mas o servidor deve receber as escolhas em ordem.
    const session = useAuthStore.getState().token;
    const done = savePreference(preference, session);
    pendingSave = { session, done };
    await done;
    if (pendingSave?.done === done) pendingSave = undefined;
  },

  async loadFromServer() {
    const request = ++revision;
    const session = useAuthStore.getState().token;
    try {
      const { data: saved } = await api.get<{ theme?: unknown }>(
        APPEARANCE_URL,
      );
      if (request !== revision || session !== useAuthStore.getState().token)
        return;
      set({
        preference: adopt(
          isThemePreference(saved?.theme) ? saved.theme : DEFAULT_THEME,
        ),
      });
    } catch {
      // Mantém o tema já aplicado pelo navegador.
    }
  },

  refreshSystem() {
    if (get().preference === 'system') applyTheme('system');
  },
}));
