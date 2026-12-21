import { useEffect } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useThemeStore } from '../stores/themeStore';

/** Carrega o tema da conta ao entrar e acompanha o computador enquanto a escolha for "Sistema" (AC-03). */
export function useThemeSync(): void {
  const userId = useAuthStore((state) => state.user?.sub);
  const loadFromServer = useThemeStore((state) => state.loadFromServer);
  const refreshSystem = useThemeStore((state) => state.refreshSystem);

  useEffect(() => {
    if (userId) void loadFromServer();
  }, [userId, loadFromServer]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    query.addEventListener('change', refreshSystem);
    return () => query.removeEventListener('change', refreshSystem);
  }, [refreshSystem]);
}
