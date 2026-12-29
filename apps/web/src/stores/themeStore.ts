import { create } from 'zustand';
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

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: readStoredTheme(),

  async setPreference(preference) {
    set({ preference: adopt(preference) });
    try {
      await api.put(APPEARANCE_URL, { theme: preference });
    } catch {
      // Sem rede ou sessão vencida: a escolha vale neste navegador e é regravada na próxima troca.
    }
  },

  async loadFromServer() {
    try {
      const { data: saved } = await api.get<{ theme?: unknown }>(
        APPEARANCE_URL,
      );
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
