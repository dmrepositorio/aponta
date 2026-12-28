import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { TabsProvider, useOpenInTab } from '../../contexts/TabsContext';
import { TabBar } from './TabBar';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
}

function OpenButton({ path, title }: { path: string; title: string }) {
  const openInTab = useOpenInTab();
  return (
    <button type="button" onClick={() => openInTab(path, title)}>
      Open {title}
    </button>
  );
}

function renderBar(initialEntries: string[] = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <TabsProvider>
        <TabBar />
        <LocationProbe />
        <OpenButton path="/tickets/t1" title="#AP-0001 - Impressora" />
        <Routes>
          <Route path="*" element={<div>page</div>} />
        </Routes>
      </TabsProvider>
    </MemoryRouter>,
  );
}

describe('TabBar', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('DMTE-501 AC-01: the only tab has no close button', () => {
    renderBar();
    expect(screen.getByRole('tab', { name: 'Chamados' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Fechar aba' }),
    ).not.toBeInTheDocument();
  });

  it('#727: "Fechar todas" deixa só Chamados e navega para ela', async () => {
    const user = userEvent.setup();
    renderBar();
    expect(
      screen.queryByRole('button', { name: 'Fechar todas' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Open #AP-0001/ }));
    await user.click(screen.getByRole('button', { name: 'Fechar todas' }));
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(screen.getByRole('tab', { name: 'Chamados' })).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/');
    expect(screen.getByTestId('location-probe')).not.toHaveTextContent(
      '/tickets',
    );
  });

  it('DMTE-501 AC-01: with two tabs, "Chamados" also has a close button', async () => {
    const user = userEvent.setup();
    renderBar();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));

    expect(
      within(screen.getByRole('tab', { name: 'Chamados' })).getByRole(
        'button',
        {
          name: 'Fechar aba',
        },
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('tab', { name: /AP-0001/ })).getByRole('button', {
        name: 'Fechar aba',
      }),
    ).toBeInTheDocument();
  });

  it('DMTE-501 AC-04: the active tab is green (brand tokens) and the inactive one is not', async () => {
    const user = userEvent.setup();
    renderBar();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));

    const active = screen.getByRole('tab', { name: /AP-0001/ });
    expect(active).toHaveClass(
      'bg-brand-100',
      'text-brand-700',
      'border-brand-200',
    );
    expect(active.className).not.toMatch(/gray-80|#[0-9a-fA-F]{3,8}/);
    expect(screen.getByRole('tab', { name: 'Chamados' })).not.toHaveClass(
      'bg-brand-100',
    );
  });

  it('DMTE-501 AC-02: closing the active "Chamados" tab through its button goes to the neighbor', async () => {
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
    const user = userEvent.setup();
    renderBar(['/']);

    await user.click(
      within(screen.getByRole('tab', { name: 'Chamados' })).getByRole(
        'button',
        {
          name: 'Fechar aba',
        },
      ),
    );

    expect(
      screen.queryByRole('tab', { name: 'Chamados' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );
  });

  it('DMTE-501 AC-05: tabs saved with the old closable:false shape can be closed', async () => {
    sessionStorage.setItem(
      'aponta_tabs',
      JSON.stringify([
        { id: '/', path: '/', title: 'Chamados', closable: false },
        {
          id: '/tickets/t1',
          path: '/tickets/t1',
          title: '#AP-0001 - Impressora',
          closable: true,
        },
      ]),
    );
    const user = userEvent.setup();
    renderBar(['/tickets/t1']);

    await user.click(
      within(screen.getByRole('tab', { name: 'Chamados' })).getByRole(
        'button',
        {
          name: 'Fechar aba',
        },
      ),
    );

    expect(
      screen.queryByRole('tab', { name: 'Chamados' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /AP-0001/ })).toBeInTheDocument();
  });

  it('marks the tab matching the current location as active', () => {
    renderBar();
    expect(screen.getByRole('tab', { name: 'Chamados' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('clicking a tab navigates to its path', async () => {
    const user = userEvent.setup();
    renderBar();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );

    await user.click(screen.getByRole('tab', { name: 'Chamados' }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/');
  });

  it('closes a closable tab via its close button without navigating the still-active tab', async () => {
    const user = userEvent.setup();
    renderBar();

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));
    await user.click(screen.getByRole('tab', { name: 'Chamados' }));

    expect(screen.getByRole('tab', { name: /AP-0001/ })).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('tab', { name: /AP-0001/ })).getByRole('button', {
        name: 'Fechar aba',
      }),
    );
    expect(
      screen.queryByRole('tab', { name: /AP-0001/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/');
  });

  it("RODADA 2: the close button's accessible name never collides with another button named after the tab title (e.g. the Busca avançada toggle)", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TabsProvider>
          <button type="button">Busca avançada</button>
          <TabBar />
          <OpenButton path="/tickets/search" title="Busca avançada" />
          <LocationProbe />
          <Routes>
            <Route path="*" element={<div>page</div>} />
          </Routes>
        </TabsProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByText('Open Busca avançada'));

    // Playwright's getByRole name matching is a case-insensitive SUBSTRING
    // match (unlike RTL's exact match), so the original bug —
    // `aria-label="Fechar Busca avançada"` — made
    // `getByRole('button', { name: 'Busca avançada' })` resolve to two
    // elements in the real e2e suite (dashboard.spec.ts) even though an
    // RTL query on the same markup stayed unambiguous. Assert on the
    // aria-label content directly so this test catches the regression
    // regardless of which query engine is matching names.
    const tab = screen.getByRole('tab', { name: /Busca avançada/i });
    const closeButton = within(tab).getByRole('button');
    expect(closeButton.getAttribute('aria-label')).not.toMatch(
      /Busca avançada/i,
    );
    expect(closeButton).toHaveAccessibleName('Fechar aba');
    expect(closeButton).toHaveAccessibleDescription('Busca avançada');
  });

  it('DMTE-541 AC-10: on a route that is not a tab, shows an extra active tab with the menu title and no close button', () => {
    renderBar(['/organizations']);

    const extra = screen.getByRole('tab', { name: 'Clientes' });
    expect(extra).toHaveAttribute('aria-selected', 'true');
    expect(
      within(extra).queryByRole('button', { name: 'Fechar aba' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Chamados' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  it('DMTE-541 AC-10: the extra tab is not saved in sessionStorage and disappears when navigating away', async () => {
    const user = userEvent.setup();
    renderBar(['/organizations']);

    expect(screen.getByRole('tab', { name: 'Clientes' })).toBeInTheDocument();
    expect(sessionStorage.getItem('aponta_tabs') ?? '').not.toContain(
      '/organizations',
    );

    await user.click(screen.getByRole('tab', { name: 'Chamados' }));

    expect(
      screen.queryByRole('tab', { name: 'Clientes' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Chamados' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(sessionStorage.getItem('aponta_tabs') ?? '').not.toContain(
      '/organizations',
    );
  });

  it('DMTE-541 AC-10: no extra tab when the route is already a tab or is not in the menu', () => {
    const home = renderBar(['/']);
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    home.unmount();

    renderBar(['/rota-desconhecida']);
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(
      screen.queryByRole('tab', { name: /desconhecida/i }),
    ).not.toBeInTheDocument();
  });

  it('DMTE-541 AC-10: an open tab keeps behaving as before while the extra tab is shown', async () => {
    const user = userEvent.setup();
    renderBar(['/organizations']);

    await user.click(screen.getByText('Open #AP-0001 - Impressora'));

    expect(
      screen.queryByRole('tab', { name: 'Clientes' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /AP-0001/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      within(screen.getByRole('tab', { name: 'Chamados' })).getByRole(
        'button',
        {
          name: 'Fechar aba',
        },
      ),
    ).toBeInTheDocument();
  });
});
