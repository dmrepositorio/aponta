export type ThemeChoice = 'light' | 'dark' | 'system';

/** Cópia local da escolha, lida por public/theme-init.js antes de a aplicação carregar (#721). */
const THEME_STORAGE_KEY = 'aponta_theme';

const systemDarkQuery = () =>
  window.matchMedia?.('(prefers-color-scheme: dark)');

export const isThemeChoice = (value: unknown): value is ThemeChoice =>
  value === 'light' || value === 'dark' || value === 'system';

export function applyTheme(choice: ThemeChoice): void {
  const dark =
    choice === 'dark' || (choice === 'system' && !!systemDarkQuery()?.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Sem armazenamento, só a próxima abertura começa no claro até a conta responder.
  }
}

/** Reaplica quando o computador muda de tema; devolve a função que para de observar. */
export function followSystemTheme(): () => void {
  const query = systemDarkQuery();
  const reapply = () => applyTheme('system');
  query?.addEventListener('change', reapply);
  return () => query?.removeEventListener('change', reapply);
}
