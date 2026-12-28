import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../lib/api';
import {
  applyTheme,
  followSystemTheme,
  isThemeChoice,
  type ThemeChoice,
} from '../lib/theme';
import { useAuthStore } from '../stores/authStore';

const THEME_URL = '/me/screen-preferences/appearance';

/** Tema da conta (#721): vale em qualquer computador e, sem escolha gravada, é o claro. */
export function useThemePreference() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.sub);
  // Por usuário: quem entra depois no mesmo navegador não herda o tema de quem saiu.
  const queryKey = ['theme-preference', userId];
  const { data: theme } = useQuery<ThemeChoice>({
    queryKey,
    enabled: !!userId,
    staleTime: Infinity,
    queryFn: async () => {
      const appearance = (await api.get<{ theme?: unknown }>(THEME_URL)).data;
      return isThemeChoice(appearance?.theme) ? appearance.theme : 'light';
    },
  });

  useEffect(() => {
    if (!theme) return undefined;
    applyTheme(theme);
    return theme === 'system' ? followSystemTheme() : undefined;
  }, [theme]);

  const chooseTheme = (choice: ThemeChoice) => {
    queryClient.setQueryData(queryKey, choice);
    // Como nas preferências de tela: se a gravação falhar, a escolha vale nesta sessão.
    void api.put(THEME_URL, { theme: choice }).catch(() => undefined);
  };

  return { theme: theme ?? 'light', chooseTheme };
}
