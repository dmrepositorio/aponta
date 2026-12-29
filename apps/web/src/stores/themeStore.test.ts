import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from './authStore';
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
    let release = () => {};
    vi.mocked(api.put).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ data: {} });
        }),
    );
    const pending = useThemeStore.getState().setPreference('dark');
    expect(htmlTheme()).toBe('dark');
    expect(useThemeStore.getState().preference).toBe('dark');
    release();
    await pending;
  });

  it('AC-02: uma leitura pendente não desfaz a escolha mais recente', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: { theme: 'light' } });
    vi.mocked(api.put).mockResolvedValueOnce({ data: {} });
    const pending = useThemeStore.getState().loadFromServer();
    await useThemeStore.getState().setPreference('dark');
    await pending;
    expect(htmlTheme()).toBe('dark');
    expect(useThemeStore.getState().preference).toBe('dark');
    expect(localStorage.getItem('aponta_theme')).toBe('dark');
  });

  it('AC-07: ignora o resultado da sessão encerrada', async () => {
    useAuthStore.setState({ token: 'sessao-anterior' });
    vi.mocked(api.get).mockResolvedValueOnce({ data: { theme: 'dark' } });
    const pending = useThemeStore.getState().loadFromServer();
    useAuthStore.setState({ token: null });
    await pending;
    expect(htmlTheme()).toBeNull();
    expect(localStorage.getItem('aponta_theme')).toBeNull();
  });

  it('AC-02: a última consulta prevalece quando as respostas chegam fora de ordem', async () => {
    let finish = () => {};
    vi.mocked(api.get)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ data: { theme: 'dark' } });
          }),
      )
      .mockResolvedValueOnce({ data: { theme: 'light' } });
    const pending = useThemeStore.getState().loadFromServer();
    await useThemeStore.getState().loadFromServer();
    finish();
    await pending;
    expect(htmlTheme()).toBe('light');
  });

  it('AC-02: duas trocas rápidas são salvas na ordem da escolha', async () => {
    useAuthStore.setState({ token: 'sessao-ativa' });
    let release = () => {};
    vi.mocked(api.put)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = () => resolve({ data: {} });
          }),
      )
      .mockResolvedValueOnce({ data: {} });
    const first = useThemeStore.getState().setPreference('dark');
    const second = useThemeStore.getState().setPreference('system');
    expect(useThemeStore.getState().preference).toBe('system');
    expect(api.put).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([first, second]);
    expect(api.put).toHaveBeenLastCalledWith(
      '/me/screen-preferences/appearance',
      { theme: 'system' },
    );
    useAuthStore.setState({ token: null });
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
