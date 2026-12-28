import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { UserMenu } from './UserMenu';
import { useAuthStore } from '../../stores/authStore';

vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>(
      'react-router-dom',
    );
  return { ...actual, useNavigate: vi.fn(() => vi.fn()) };
});

vi.mock('../../lib/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));

describe('UserMenu', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => undefined));
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'alfredo@dmtecnologia.com.br', role: 'ADMIN' },
    });
  });

  function renderMenu() {
    return render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <UserMenu />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('shows the user email as the trigger and hides the dropdown initially', () => {
    renderMenu();
    expect(screen.getByText('alfredo@dmtecnologia.com.br')).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /minha conta/i }),
    ).not.toBeInTheDocument();
  });

  it('#892: mostra o nome cadastrado no lugar do e-mail', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { name: 'Seed Agent' } });
    renderMenu();
    expect(await screen.findByText('Seed Agent')).toBeInTheDocument();
    expect(
      screen.queryByText('alfredo@dmtecnologia.com.br'),
    ).not.toBeInTheDocument();
  });

  it('#721: oferece os três temas, marca o atual e grava a troca', async () => {
    const user = userEvent.setup();
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    vi.mocked(api.put).mockResolvedValue({ data: {} });
    renderMenu();
    await user.click(screen.getByText('alfredo@dmtecnologia.com.br'));
    expect(screen.getByText('Tema claro')).toHaveTextContent('(atual)');
    expect(screen.getByText('Tema do sistema')).toBeInTheDocument();
    await user.click(screen.getByText('Tema escuro'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(api.put).toHaveBeenCalledWith('/me/screen-preferences/appearance', {
      theme: 'dark',
    });
  });

  it('opens the dropdown with Minha Conta and Sair when clicked, and navigates to /my-account', async () => {
    const user = userEvent.setup();
    const navigateMock = vi.fn();
    vi.mocked(useNavigate).mockReturnValue(navigateMock);
    renderMenu();

    await user.click(screen.getByText('alfredo@dmtecnologia.com.br'));

    const myAccountItem = screen.getByRole('menuitem', {
      name: /minha conta/i,
    });
    expect(myAccountItem).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /sair/i })).toBeInTheDocument();

    await user.click(myAccountItem);
    expect(navigateMock).toHaveBeenCalledWith('/my-account');
  });

  it('calls logout when Sair is clicked', async () => {
    const user = userEvent.setup();
    const logoutSpy = vi.fn();
    useAuthStore.setState({ logout: logoutSpy });
    renderMenu();

    await user.click(screen.getByText('alfredo@dmtecnologia.com.br'));
    await user.click(screen.getByRole('menuitem', { name: /sair/i }));

    expect(logoutSpy).toHaveBeenCalled();
  });
});
