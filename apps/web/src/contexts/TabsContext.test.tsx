import { useAuthStore } from '../stores/authStore';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { TabsProvider, useTabs, useOpenInTab } from './TabsContext';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
}

function SearchProbe() {
  const location = useLocation();
  return <div data-testid="search-probe">{location.search}</div>;
}

function OpenButton({ path, title }: { path: string; title: string }) {
  const openInTab = useOpenInTab();
  return (
    <button type="button" onClick={() => openInTab(path, title)}>
      Open {title}
    </button>
  );
}

function TabsProbe() {
  const { tabs, closeTab } = useTabs();
  return (
    <ul>
      {tabs.map((tab) => (
        <li key={tab.id} data-testid={`tab-${tab.path}`}>
          {tab.title}
          <button
            type="button"
            onClick={() => closeTab(tab.path)}
            aria-label={`Fechar ${tab.title}`}
          >
            x
          </button>
        </li>
      ))}
    </ul>
  );
}

function renderApp(initialEntries: string[] = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <TabsProvider>
        <LocationProbe />
        <SearchProbe />
        <TabsProbe />
        <OpenButton
          path="/tickets/search?priority=HIGH"
          title="Busca avançada"
        />
        <OpenButton path="/tickets/t1" title="#AP-0001 - Impressora" />
        <OpenButton path="/tickets/t2" title="#AP-0002 - VPN" />
        <Routes>
          <Route path="*" element={<div>page</div>} />
        </Routes>
      </TabsProvider>
    </MemoryRouter>,
  );
}

describe('TabsContext', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('starts with the "Chamados" tab for the root path', () => {
    renderApp();
    expect(screen.getByTestId('tab-/')).toHaveTextContent('Chamados');
  });

  it('DMTE-501 AC-01: closeTab on the only remaining tab does not remove it', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByLabelText('Fechar Chamados'));

    expect(screen.getByTestId('tab-/')).toHaveTextContent('Chamados');
  });

  describe('DMTE-501 AC-02: fechar a aba "Chamados"', () => {
    beforeEach(() => {
      sessionStorage.setItem(
        'aponta_tabs',
        JSON.stringify([
          { id: '/', path: '/', title: 'Chamados' },
          {
            id: '/tickets/t1',
            path: '/tickets/t1',
            title: '#AP-0001 - Impressora',
          },
        ]),
      );
    });

    it('DMTE-501 AC-02: closing the active "Chamados" tab goes to its neighbor', async () => {
      const user = userEvent.setup();
      renderApp(['/']);

      await user.click(screen.getByLabelText('Fechar Chamados'));

      expect(screen.queryByTestId('tab-/')).not.toBeInTheDocument();
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/tickets/t1',
      );
    });

    it('DMTE-501 AC-02: closing "Chamados" while another tab is active keeps the current route', async () => {
      const user = userEvent.setup();
      renderApp(['/tickets/t1']);

      await user.click(screen.getByLabelText('Fechar Chamados'));

      expect(screen.queryByTestId('tab-/')).not.toBeInTheDocument();
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/tickets/t1',
      );
    });
  });

  it('opening a path creates a new tab and navigates to it', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));

    expect(screen.getByTestId('tab-/tickets/t1')).toHaveTextContent(
      '#AP-0001 - Impressora',
    );
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );
  });

  it('F3-15 ADV-04: abrir um caminho com query guarda a aba pelo pathname e navega com a query', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByText('Open Busca avançada'));

    expect(screen.getByTestId('tab-/tickets/search')).toHaveTextContent(
      'Busca avançada',
    );
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/search',
    );
    expect(screen.getByTestId('search-probe')).toHaveTextContent(
      '?priority=HIGH',
    );
  });

  it('reopening an already-open path activates it instead of duplicating the tab', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));
    await user.click(screen.getByText('Open #AP-0002 - VPN'));
    await user.click(screen.getByText('Open #AP-0001 - Impressora'));

    expect(screen.getAllByTestId('tab-/tickets/t1')).toHaveLength(1);
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );
  });

  it('closing the active tab activates the previous neighbor', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));
    await user.click(screen.getByText('Open #AP-0002 - VPN'));
    // Active tab is now /tickets/t2; close it.
    await user.click(screen.getByLabelText('Fechar #AP-0002 - VPN'));

    expect(screen.queryByTestId('tab-/tickets/t2')).not.toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );
  });

  it('closing a non-active tab does not change the current location', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));
    await user.click(screen.getByText('Open #AP-0002 - VPN'));
    // Active tab is /tickets/t2; close the OTHER one.
    await user.click(screen.getByLabelText('Fechar #AP-0001 - Impressora'));

    expect(screen.queryByTestId('tab-/tickets/t1')).not.toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t2',
    );
  });

  it('persists open tabs in sessionStorage and restores them on remount (survives refresh)', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));
    unmount();

    renderApp(['/tickets/t1']);
    expect(screen.getByTestId('tab-/tickets/t1')).toHaveTextContent(
      '#AP-0001 - Impressora',
    );
  });
});

it('restaura o acompanhamento e o filtro da aba Chamados ao fechar o detalhe', async () => {
  sessionStorage.clear();
  const user = userEvent.setup();
  renderApp(['/tickets?acompanhar=1&status=PENDING_CUSTOMER']);
  await user.click(screen.getByText('Open #AP-0001 - Impressora'));
  await user.click(screen.getByLabelText('Fechar #AP-0001 - Impressora'));
  expect(screen.getByTestId('search-probe')).toHaveTextContent(
    '?acompanhar=1&status=PENDING_CUSTOMER',
  );
});
it('preserva a aba na recarga da mesma conta e não restaura o título para outro cliente', async () => {
  sessionStorage.clear();
  const user = userEvent.setup();
  const signIn = (sub: string) =>
    useAuthStore.setState({
      user: { sub, email: sub + '@example.test', role: 'CLIENT' },
    });
  try {
    signIn('cliente-1');
    const first = renderApp();
    await user.click(screen.getByText('Open #AP-0001 - Impressora'));
    first.unmount();
    const reload = renderApp();
    expect(screen.getByTestId('tab-/tickets/t1')).toBeInTheDocument();
    reload.unmount();
    signIn('cliente-2');
    renderApp();
    expect(screen.queryByTestId('tab-/tickets/t1')).not.toBeInTheDocument();
  } finally {
    useAuthStore.setState({ user: null });
    sessionStorage.clear();
  }
});
