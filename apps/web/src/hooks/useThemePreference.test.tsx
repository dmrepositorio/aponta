import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { useThemePreference } from './useThemePreference';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));

const shownTheme = () => document.documentElement.dataset.theme;

function mountTheme(stored: unknown) {
  vi.mocked(api.get).mockResolvedValue({ data: stored });
  vi.mocked(api.put).mockResolvedValue({ data: {} });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(() => useThemePreference(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

/** Computador de mentira: `change` simula a troca do tema do sistema. */
function stubSystemTheme(matches: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches,
    addEventListener: (_event: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_event: string, listener: () => void) =>
      listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return (dark: boolean) => {
    query.matches = dark;
    listeners.forEach((listener) => listener());
  };
}

describe('tema por usuário (#721)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'u@example.com', role: 'AGENT' },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sem escolha gravada fica no claro', async () => {
    mountTheme({});
    await waitFor(() => expect(shownTheme()).toBe('light'));
  });

  it('aplica o tema da conta e o guarda para a próxima abertura', async () => {
    mountTheme({ theme: 'dark' });
    await waitFor(() => expect(shownTheme()).toBe('dark'));
    expect(localStorage.getItem('aponta_theme')).toBe('dark');
  });

  it('a troca vale na hora e é gravada na conta', async () => {
    const { result } = mountTheme({});
    await waitFor(() => expect(shownTheme()).toBe('light'));
    act(() => result.current.chooseTheme('dark'));
    await waitFor(() => expect(shownTheme()).toBe('dark'));
    expect(api.put).toHaveBeenCalledWith('/me/screen-preferences/appearance', {
      theme: 'dark',
    });
  });

  it('em "Sistema" acompanha o computador, e deixa de acompanhar em "Claro"', async () => {
    const changeSystem = stubSystemTheme(false);
    const { result } = mountTheme({ theme: 'system' });
    await waitFor(() => expect(shownTheme()).toBe('light'));
    act(() => changeSystem(true));
    expect(shownTheme()).toBe('dark');
    act(() => result.current.chooseTheme('light'));
    await waitFor(() => expect(shownTheme()).toBe('light'));
    act(() => changeSystem(true));
    expect(shownTheme()).toBe('light');
  });
});
