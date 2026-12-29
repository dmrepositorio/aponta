import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserMenu } from './UserMenu';
import { useAuthStore } from '../../stores/authStore';
import { useThemeStore } from '../../stores/themeStore';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({
  api: { get: vi.fn(), put: vi.fn().mockResolvedValue({ data: {} }) },
}));

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn() }),
  );
  useThemeStore.setState({ preference: 'light' });
  useAuthStore.setState({
    token: 't',
    user: { sub: 'u-1', email: 'ana@empresa.com', role: 'CLIENT' },
  });
});

const openMenu = async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <UserMenu />
    </MemoryRouter>,
  );
  await user.click(screen.getByText('ana@empresa.com'));
  return user;
};

describe('UserMenu: tema (#721)', () => {
  it('oferece Claro, Escuro e Sistema a qualquer perfil, sem permissão nova', async () => {
    await openMenu();
    for (const name of [/tema claro/i, /tema escuro/i, /tema do sistema/i])
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
  });

  it('AC-01: escolher Escuro muda a tela na hora e grava na conta', async () => {
    const user = await openMenu();
    await user.click(screen.getByRole('menuitem', { name: /tema escuro/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(api.put).toHaveBeenCalledWith('/me/screen-preferences/appearance', {
      theme: 'dark',
    });
  });

  it('marca a opção em uso para leitor de tela', async () => {
    useThemeStore.setState({ preference: 'dark' });
    await openMenu();
    expect(
      screen.getByRole('menuitem', { name: /tema escuro.*selecionado/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: /^tema claro$/i }),
    ).toBeInTheDocument();
  });

  it('Minha Conta e Sair continuam no menu', async () => {
    await openMenu();
    expect(
      screen.getByRole('menuitem', { name: /minha conta/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /sair/i })).toBeInTheDocument();
  });
});
