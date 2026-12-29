// #721: tema claro, escuro ou do sistema. O padrão é Claro.
export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/**
 * Chave do navegador. Existe só para o primeiro desenho da página (`public/theme-init.js` lê a
 * mesma chave antes do React subir, sem clarão branco); a fonte da verdade é a conta do usuário.
 */
export const THEME_STORAGE_KEY = 'aponta_theme';
export const DEFAULT_THEME: ThemePreference = 'light';

export const isThemePreference = (value: unknown): value is ThemePreference =>
  value === 'light' || value === 'dark' || value === 'system';

export const resolveTheme = (
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme =>
  preference === 'system' ? (systemPrefersDark ? 'dark' : 'light') : preference;

export const systemPrefersDark = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

export function readStoredTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function storeTheme(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Armazenamento bloqueado: o tema ainda vale na sessão e na conta.
  }
}

/** Aplica no <html>: `data-theme` liga os tokens escuros e `color-scheme` ajusta barras e campos nativos. */
export function applyTheme(
  preference: ThemePreference,
  root: HTMLElement = document.documentElement,
): ResolvedTheme {
  const resolved = resolveTheme(preference, systemPrefersDark());
  root.setAttribute('data-theme', resolved);
  root.style.colorScheme = resolved;
  return resolved;
}
