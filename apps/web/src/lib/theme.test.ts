import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  readStoredTheme,
  resolveTheme,
  storeTheme,
} from './theme';

const mockSystem = (dark: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({ matches: dark, addEventListener: vi.fn() }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('tema (#721)', () => {
  it('AC-03: "Sistema" segue o computador; claro e escuro ignoram o computador', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('o padrão é Claro, também com valor estranho guardado', () => {
    expect(readStoredTheme()).toBe('light');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'azul');
    expect(readStoredTheme()).toBe('light');
  });

  it('guarda e relê a escolha', () => {
    storeTheme('dark');
    expect(readStoredTheme()).toBe('dark');
  });

  it('AC-01: aplica no <html> com data-theme e color-scheme', () => {
    mockSystem(false);
    expect(applyTheme('dark')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('AC-03: "Sistema" aplica o que o computador pede agora', () => {
    mockSystem(true);
    applyTheme('system');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    mockSystem(false);
    applyTheme('system');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
