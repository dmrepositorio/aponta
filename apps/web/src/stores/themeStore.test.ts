import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useThemeStore } from './themeStore';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), put: vi.fn() },
}));

const htmlTheme = () => document.documentElement.getAttribute('data-theme');

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn() }),
  );
  useThemeStore.setState({ preference: 'light' });
});

describe('themeStore (#721)', () => {
  it('AC-01: troca a tela na hora, antes de a API responder', async () => {
    vi.mocked(api.put).mockReturnValue(new Promise(() => undefined));
    void useThemeStore.getState().setPreference('dark');
    expect(htmlTheme()).toBe('dark');
    expect(useThemeStore.getState().preference).toBe('dark');
  });

  it('AC-02: grava a escolha na conta pela tela appearance', async () => {
    vi.mocked(api.put).mockResolvedValue({ data: {} });
    await useThemeStore.getState().setPreference('system');
    expect(api.put).toHaveBeenCalledWith('/me/screen-preferences/appearance', {
      theme: 'system',
    });
  });

  it('se a gravação falhar, o tema continua trocado neste navegador', async () => {
    vi.mocked(api.put).mockRejectedValue(new Error('offline'));
    await useThemeStore.getState().setPreference('dark');
    expect(htmlTheme()).toBe('dark');
    expect(window.localStorage.getItem('aponta_theme')).toBe('dark');
  });

  it('AC-02: ao entrar, a preferência da conta vale (outro navegador)', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { theme: 'dark' } });
    await useThemeStore.getState().loadFromServer();
    expect(htmlTheme()).toBe('dark');
    expect(window.localStorage.getItem('aponta_theme')).toBe('dark');
  });

  it('AC-07: conta sem preferência volta ao Claro, não herda o escuro do usuário anterior', async () => {
    window.localStorage.setItem('aponta_theme', 'dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    await useThemeStore.getState().loadFromServer();
    expect(htmlTheme()).toBe('light');
  });

  it('falha ao ler a conta mantém o tema que já estava aplicado', async () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    vi.mocked(api.get).mockRejectedValue(new Error('offline'));
    await useThemeStore.getState().loadFromServer();
    expect(htmlTheme()).toBe('dark');
  });

  it('AC-03: refreshSystem só mexe quando a escolha é "Sistema"', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn() }),
    );
    useThemeStore.setState({ preference: 'light' });
    useThemeStore.getState().refreshSystem();
    expect(htmlTheme()).toBeNull();
    useThemeStore.setState({ preference: 'system' });
    useThemeStore.getState().refreshSystem();
    expect(htmlTheme()).toBe('dark');
  });
});
