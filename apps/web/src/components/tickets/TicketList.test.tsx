import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import type { Ticket } from '../../hooks/useTickets';
import { TicketList } from './TicketList';
import { heightContractProblems } from '../../test-utils/controlHeight';

// DMTE-527 AC-14: a preferência de tela vem do servidor (GET/PUT /me/screen-preferences/tickets-list).
vi.mock('../../lib/api', () => ({
  api: {
    get: vi.fn(),
    put: vi.fn(),
  },
}));

const PREF_URL = '/me/screen-preferences/tickets-list';
/** Servidor falso: a preferência gravada (PUT) é a que o GET devolve; `{}` quando não há linha. */
let serverPreference: unknown = {};
beforeEach(() => {
  serverPreference = {};
  vi.mocked(api.get).mockReset();
  vi.mocked(api.put).mockReset();
  vi.mocked(api.get).mockImplementation((async (url: string) => {
    if (url === PREF_URL) return { data: serverPreference };
    throw new Error(`Unexpected GET ${url}`);
  }) as never);
  vi.mocked(api.put).mockImplementation((async (url: string, body: unknown) => {
    if (url === PREF_URL) serverPreference = body;
    return { data: body };
  }) as never);
});
/** A gravação no servidor espera 400 ms (AC-14); dá tempo antes de remontar a tela. */
const waitForSave = () =>
  act(() => new Promise<void>((done) => setTimeout(done, 450)));

/** A tela só desenha depois da leitura da preferência: espera os controles (ausentes no esqueleto e no erro). */
async function waitForList(props: { isLoading?: boolean }) {
  if (props.isLoading) return;
  if (window.matchMedia?.('(max-width: 639px)').matches)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Organizar lista' }),
    );
  await screen.findByRole('combobox', { name: 'Agrupar por' });
}

const ticketA: Ticket = {
  id: 't1',
  protocol: 'AP-2026-0001',
  title: 'Printer broken',
  description: 'desc',
  status: 'OPEN',
  priority: 'HIGH',
  requesterId: 'r1',
  requester: {
    id: 'r1',
    name: 'Maria Souza',
    email: 'maria@acme.com',
    organizationId: 'org-1',
    organization: { id: 'org-1', name: 'Acme' },
  },
  agentId: 'agent-1',
  agent: { id: 'agent-1', name: 'Agente Silva' },
  serviceDeskId: 'desk-1',
  serviceDesk: { id: 'desk-1', name: 'Suporte N1' },
  stageId: 'stage-1',
  stage: { id: 'stage-1', name: 'Triagem', isInitial: true, isFinal: false },
  responseDeadline: '2026-01-01T10:00:00.000Z',
  resolveDeadline: '2026-01-02T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const ticketB: Ticket = {
  ...ticketA,
  id: 't2',
  protocol: 'AP-2026-0002',
  title: 'Email down',
  status: 'IN_PROGRESS',
  priority: 'MEDIUM',
  requester: {
    id: 'r2',
    name: 'João Pereira',
    email: 'joao@beta.com',
    organizationId: 'org-2',
    organization: { id: 'org-2', name: 'Beta' },
  },
};

async function renderList(
  props: Partial<Parameters<typeof TicketList>[0]> = {},
) {
  const defaults: Parameters<typeof TicketList>[0] = {
    tickets: [ticketA, ticketB],
    isLoading: false,
  };
  const view = render(
    <MemoryRouter>
      <TicketList {...defaults} {...props} />
    </MemoryRouter>,
  );
  await waitForList({ ...defaults, ...props });
  return view;
}

describe('TicketList (D5: Lista agrupável)', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      token: null,
      user: {
        sub: 'u1',
        email: 'a@x.com',
        role: 'ADMIN',
        organizationId: null,
      } as any,
    });
  });

  it('shows a loading indicator when isLoading is true', async () => {
    await renderList({ tickets: [], isLoading: true });
    expect(screen.getByRole('status')).toHaveTextContent(
      /carregando chamados/i,
    );
  });

  it('TKT-06: sem filtros ativos o vazio diz "Nenhum chamado ainda" e oferece "Abrir chamado"', async () => {
    await renderList({ tickets: [] });
    expect(screen.getByText('Nenhum chamado ainda')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Abrir chamado' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/tente ajustar os filtros/i),
    ).not.toBeInTheDocument();
  });

  it('renders status and priority with the new tags', async () => {
    const { container } = await renderList();
    expect(
      container.querySelectorAll('[data-ticket-tag="status"] [data-glyph]'),
    ).toHaveLength(2);
    expect(
      container.querySelectorAll(
        '[data-ticket-tag="priority"] [data-glyph^="bars-"]',
      ),
    ).toHaveLength(2);
  });

  it('renders the default columns: Número, Título, Cliente, Origem, Prioridade, Status, Estágio (AC6)', async () => {
    await renderList();
    const headerRow = screen.getAllByRole('columnheader');
    const headerLabels = headerRow.map((h) => h.textContent);
    for (const label of [
      'Número',
      'Título',
      'Cliente',
      'Origem',
      'Prioridade',
      'Status',
      'Estágio',
    ]) {
      expect(headerLabels.some((h) => h?.includes(label))).toBe(true);
    }
    // Optional columns start hidden
    expect(headerLabels.some((h) => h?.includes('Responsável'))).toBe(false);
  });

  it('DMTE-490 AC-05: shows the Aguardando Sankhya label for a ticket in that status', async () => {
    await renderList({ tickets: [{ ...ticketA, status: 'PENDING_SANKHYA' }] });
    expect(screen.getByText('Aguardando Sankhya')).toBeInTheDocument();
  });

  it('renders a row per ticket with its data, ungrouped by default', async () => {
    await renderList();
    expect(screen.getByText('AP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('Printer broken')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('groups by the chosen field, with a collapsible group row showing a count (AC6, TKT-12)', async () => {
    const user = userEvent.setup();
    await renderList();

    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'organization',
    );

    const acmeGroup = screen.getByText(/Acme.*\(1\)|Acme — 1|Acme \(1\)/i);
    expect(acmeGroup).toBeInTheDocument();
    // TKT-12: os grupos iniciam expandidos, com as linhas visíveis sem clique.
    expect(screen.getByText('AP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('AP-2026-0002')).toBeInTheDocument();

    await user.click(acmeGroup);
    expect(screen.queryByText('AP-2026-0001')).not.toBeInTheDocument();
    expect(screen.getByText('AP-2026-0002')).toBeInTheDocument();
  });

  it('AC-09: the group header exposes aria-expanded and flips it when toggled (TKT-12: começa expandido)', async () => {
    const user = userEvent.setup();
    await renderList();

    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'organization',
    );
    const header = screen.getByRole('button', { name: /Acme \(1\)/ });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('AP-2026-0001')).toBeInTheDocument();

    await user.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('AP-2026-0001')).not.toBeInTheDocument();

    await user.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('AP-2026-0001')).toBeInTheDocument();
  });

  it('"Nenhum" removes grouping and shows every row flat', async () => {
    const user = userEvent.setup();
    await renderList();

    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'organization',
    );
    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'none',
    );

    expect(screen.getByText('AP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('AP-2026-0002')).toBeInTheDocument();
  });

  it('toggles an optional column on via "Exibir colunas" and it persists after remount (D5 persistence)', async () => {
    const user = userEvent.setup();
    const { unmount } = await renderList();

    await user.click(screen.getByRole('button', { name: /exibir colunas/i }));
    await user.click(screen.getByRole('checkbox', { name: /responsável/i }));

    expect(
      screen
        .getAllByRole('columnheader')
        .some((h) => h.textContent?.includes('Responsável')),
    ).toBe(true);

    await waitForSave();
    unmount();
    await renderList();
    expect(
      screen
        .getAllByRole('columnheader')
        .some((h) => h.textContent?.includes('Responsável')),
    ).toBe(true);
  });

  it('GH-446 DET-02: as colunas de data usam o mesmo formato e fuso de Brasília do detalhe, não o fuso do navegador', async () => {
    const originalTz = process.env.TZ;
    process.env.TZ = 'Pacific/Auckland';
    try {
      const user = userEvent.setup();
      await renderList({ tickets: [ticketA] });

      await user.click(screen.getByRole('button', { name: /exibir colunas/i }));
      await user.click(
        screen.getByRole('checkbox', { name: /criado em|criação/i }),
      );

      expect(screen.getByText('31/12/2025 21:00')).toBeInTheDocument();
    } finally {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    }
  });

  it('shows the R1 warning when grouping with more than one page of results', async () => {
    const user = userEvent.setup();
    await renderList({ totalPages: 3 });

    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'organization',
    );

    expect(
      screen.getByText(/agrupando os 2 chamados desta página/i),
    ).toBeInTheDocument();
  });

  it('clicking a sortable column header calls onSortChange, toggling direction on repeated clicks', async () => {
    const onSortChange = vi.fn();
    const user = userEvent.setup();
    await renderList({ onSortChange });

    await user.click(screen.getByRole('button', { name: 'Título' }));
    expect(onSortChange).toHaveBeenCalledWith('title', 'asc');

    await user.click(screen.getByRole('button', { name: 'Título' }));
    expect(onSortChange).toHaveBeenCalledWith('title', 'desc');
  });

  describe('DMTE-502: controles na lista vazia e colunas do solicitante', () => {
    const ticketWithContact: Ticket = {
      ...ticketA,
      requester: {
        ...ticketA.requester!,
        phone: '(11) 99999-0000',
        extension: '4321',
      },
      resourceGroup: 'Financeiro',
    };
    const columnNames = [
      'E-mail do solicitante',
      'Telefone do solicitante',
      'Ramal do solicitante',
      'Grupo de recursos',
    ];
    const headers = () =>
      screen.queryAllByRole('columnheader').map((h) => h.textContent ?? '');

    it('AC-01: keeps "Agrupar por" and "Exibir colunas" next to the empty state, with no table', async () => {
      await renderList({ tickets: [] });

      expect(
        screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /exibir colunas/i }),
      ).toBeInTheDocument();
      expect(screen.getByText('Nenhum chamado ainda')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('AC-02: with an empty list, the column menu lists every column and a toggle persists for the next non-empty render', async () => {
      const user = userEvent.setup();
      const first = await renderList({ tickets: [] });

      await user.click(screen.getByRole('button', { name: /exibir colunas/i }));
      expect(screen.getAllByRole('checkbox')).toHaveLength(
        15 + columnNames.length,
      );
      await user.click(screen.getByRole('checkbox', { name: /responsável/i }));
      await waitForSave();
      first.unmount();

      await renderList();
      expect(headers().some((h) => h.includes('Responsável'))).toBe(true);
    });

    it('AC-03: the loading state still renders without the controls', async () => {
      await renderList({ tickets: [], isLoading: true });
      expect(
        screen.queryByRole('button', { name: /exibir colunas/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByLabelText(/agrupar por/i, { selector: 'select' }),
      ).not.toBeInTheDocument();
    });

    it('AC-04: offers the four new columns hidden by default and shows their values (or "—") once enabled', async () => {
      const user = userEvent.setup();
      await renderList({ tickets: [ticketWithContact, ticketB] });

      expect(headers().some((h) => columnNames.includes(h))).toBe(false);
      await user.click(screen.getByRole('button', { name: /exibir colunas/i }));
      for (const name of [
        'Número',
        'Título',
        'Cliente',
        'Origem',
        'Prioridade',
        'Status',
        'Estágio',
        'SLA',
      ]) {
        expect(screen.getByRole('checkbox', { name })).toBeChecked();
      }
      for (const name of columnNames) {
        expect(screen.getByRole('checkbox', { name })).not.toBeChecked();
        await user.click(screen.getByRole('checkbox', { name }));
      }

      expect(headers()).toEqual(expect.arrayContaining(columnNames));
      const rows = screen.getAllByRole('row');
      const first = rows[1].textContent ?? '';
      expect(first).toContain('maria@acme.com');
      expect(first).toContain('(11) 99999-0000');
      expect(first).toContain('4321');
      expect(first).toContain('Financeiro');
      const second = within(rows[2])
        .getAllByRole('cell')
        .map((c) => c.textContent);
      // Telefone, ramal e grupo de recursos vazios, mais o SLA (ticketB não traz estado de prazo).
      expect(second.filter((c) => c === '—')).toHaveLength(4);
      expect(second).toContain('joao@beta.com');
    });

    it('AC-04: a configuration saved before the new columns existed keeps them hidden', async () => {
      // AC-14/AC-15: a configuração salva vem do servidor (não mais do localStorage).
      serverPreference = {
        grid: {
          columnVisibility: { number: true, title: true, agent: true },
          density: 'compact',
        },
      };
      await renderList({ tickets: [ticketWithContact] });

      expect(headers().some((h) => h.includes('Responsável'))).toBe(true);
      expect(headers().some((h) => columnNames.includes(h))).toBe(false);
    });

    it('AC-06: without a known role the phone and extension columns are not offered', async () => {
      useAuthStore.setState({ user: null });
      const user = userEvent.setup();
      await renderList();

      await user.click(screen.getByRole('button', { name: /exibir colunas/i }));
      expect(
        screen.queryByRole('checkbox', { name: 'Telefone do solicitante' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('checkbox', { name: 'Ramal do solicitante' }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: 'E-mail do solicitante' }),
      ).toBeInTheDocument();
    });

    it('AC-01: the page-grouping note is not shown when the list is empty', async () => {
      const user = userEvent.setup();
      await renderList({ tickets: [], totalPages: 3 });

      await user.selectOptions(
        screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
        'organization',
      );

      expect(screen.queryByText(/agrupando os/i)).not.toBeInTheDocument();
    });

    it.each(['ADMIN', 'AGENT_MASTER', 'AGENT'])(
      'AC-06: %s sees the phone and extension columns in the menu',
      async (role) => {
        useAuthStore.setState({
          user: {
            sub: 'u1',
            email: 'a@x.com',
            role,
            organizationId: null,
          } as any,
        });
        const user = userEvent.setup();
        await renderList();

        await user.click(
          screen.getByRole('button', { name: /exibir colunas/i }),
        );
        expect(
          screen.getByRole('checkbox', { name: 'Telefone do solicitante' }),
        ).toBeInTheDocument();
        expect(
          screen.getByRole('checkbox', { name: 'Ramal do solicitante' }),
        ).toBeInTheDocument();
      },
    );

    it.each(['CLIENT', 'CLIENT_MASTER'])(
      'AC-06: %s does not get the phone and extension columns, and keeps the others',
      async (role) => {
        useAuthStore.setState({
          user: {
            sub: 'u1',
            email: 'a@x.com',
            role,
            organizationId: 'org-1',
          } as any,
        });
        const user = userEvent.setup();
        await renderList();

        await user.click(
          screen.getByRole('button', { name: /exibir colunas/i }),
        );
        expect(
          screen.queryByRole('checkbox', { name: 'Telefone do solicitante' }),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByRole('checkbox', { name: 'Ramal do solicitante' }),
        ).not.toBeInTheDocument();
        expect(
          screen.getByRole('checkbox', { name: 'E-mail do solicitante' }),
        ).toBeInTheDocument();
        expect(
          screen.getByRole('checkbox', { name: 'Grupo de recursos' }),
        ).toBeInTheDocument();
      },
    );
  });
});

describe('DMTE-526: abrir a linha por teclado e nova aba, e estado da ordenação', () => {
  // Cada navegação gera uma `key` nova, então o vetor mostra quantas vezes o app navegou.
  const visits: string[] = [];
  function LocationProbe() {
    const location = useLocation();
    visits.push(location.pathname);
    return <div data-testid="location-probe">{location.pathname}</div>;
  }
  async function renderWithProbe(
    props: Partial<Parameters<typeof TicketList>[0]> = {},
  ) {
    const view = render(
      <MemoryRouter>
        <TicketList tickets={[ticketA, ticketB]} isLoading={false} {...props} />
        <LocationProbe />
      </MemoryRouter>,
    );
    await waitForList(props);
    return view;
  }
  const protocolLink = (protocol: string) =>
    screen.getByRole('link', { name: protocol });
  const headerOf = (name: string) => screen.getByRole('columnheader', { name });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    visits.length = 0;
    useAuthStore.setState({
      token: null,
      user: {
        sub: 'u1',
        email: 'a@x.com',
        role: 'ADMIN',
        organizationId: null,
      } as any,
    });
  });

  it('AC-01: the Número cell is a link to the ticket, focusable, and Enter opens it', async () => {
    const user = userEvent.setup();
    await renderWithProbe();

    const link = protocolLink('AP-2026-0001');
    expect(link).toHaveAttribute('href', '/tickets/t1');
    expect(protocolLink('AP-2026-0002')).toHaveAttribute('href', '/tickets/t2');
    const tbody = screen.getAllByRole('rowgroup')[1];
    expect(within(tbody).getAllByRole('link')).toHaveLength(2);

    link.focus();
    expect(link).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );
  });

  it('AC-02: a plain click opens the ticket once; Ctrl, Meta, Shift and middle click are left to the browser', async () => {
    await renderWithProbe();
    const link = protocolLink('AP-2026-0001');
    const before = visits.length;

    expect(fireEvent.click(link)).toBe(false);
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );
    expect(visits.length - before).toBe(1);

    visits.length = 0;
    const other = protocolLink('AP-2026-0002');
    for (const modifier of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { button: 1 },
    ]) {
      expect(fireEvent.click(other, modifier)).toBe(true);
    }
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t1',
    );
    expect(visits).toHaveLength(0);
  });

  it('AC-03: clicking another cell still opens the ticket, and the group header does not', async () => {
    const user = userEvent.setup();
    await renderWithProbe();
    await user.click(screen.getByText('Email down'));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t2',
    );

    visits.length = 0;
    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'organization',
    );
    await user.click(screen.getByRole('button', { name: /Acme/ }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t2',
    );
    expect(visits).toHaveLength(0);
  });

  it('AC-04: only the sorted column carries aria-sort and a direction arrow, and both follow the clicks', async () => {
    const user = userEvent.setup();
    await renderWithProbe({ sortBy: 'title', sortDir: 'desc' });

    expect(headerOf('Título')).toHaveAttribute('aria-sort', 'descending');
    const sorted = screen
      .getAllByRole('columnheader')
      .filter((th) => th.hasAttribute('aria-sort'));
    expect(sorted).toHaveLength(1);
    expect(
      headerOf('Título').querySelector('svg[aria-hidden="true"]'),
    ).toHaveClass('lucide-arrow-down');
    expect(headerOf('Número').querySelector('svg')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Título' }));
    expect(headerOf('Título')).toHaveAttribute('aria-sort', 'ascending');
    expect(headerOf('Título').querySelector('svg')).toHaveClass(
      'lucide-arrow-up',
    );

    await user.click(screen.getByRole('button', { name: 'Número' }));
    expect(headerOf('Número')).toHaveAttribute('aria-sort', 'ascending');
    expect(headerOf('Título')).not.toHaveAttribute('aria-sort');
    expect(headerOf('Título').querySelector('svg')).toBeNull();
  });

  it('AC-04: without sortBy no header has aria-sort', async () => {
    await renderWithProbe();
    expect(
      screen
        .getAllByRole('columnheader')
        .some((th) => th.hasAttribute('aria-sort')),
    ).toBe(false);
  });

  it('AC-05: the row uses the grid-row-hover token and the controls show a focus ring', async () => {
    await renderWithProbe();
    const row = protocolLink('AP-2026-0001').closest('tr') as HTMLElement;
    expect(row).toHaveClass(
      'hover:bg-grid-row-hover',
      'focus-within:bg-grid-row-hover',
    );
    expect(row).not.toHaveClass('hover:bg-gray-80');
    for (const control of [
      protocolLink('AP-2026-0001'),
      screen.getByRole('button', { name: 'Título' }),
    ]) {
      expect(control).toHaveClass(
        'focus-visible:ring-2',
        'focus-visible:ring-brand-500',
      );
    }
  });

  it('AC-06: the protocol link text reaches 4.5:1 over white and over grid-row-hover', async () => {
    await renderWithProbe();
    const css = readFileSync(resolve(__dirname, '../../styles.css'), 'utf8');
    const hex = (token: string) => {
      const match = css.match(
        new RegExp(`--color-${token}:\\s*#([0-9a-f]{6})`, 'i'),
      );
      if (!match) throw new Error('token not found: ' + token);
      return match[1];
    };
    const luminance = (value: string) =>
      [0, 2, 4]
        .map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const textToken = Array.from(protocolLink('AP-2026-0001').classList)
      .find((name) => /^text-(brand|gray)-\d+$/.test(name))
      ?.slice('text-'.length);
    expect(textToken).toBeDefined();
    const text = hex(textToken as string);
    expect(contrast(text, 'ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(text, hex('grid-row-hover'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('DMTE-527 ticket 1: Lista com altura por faixa e tags sem quebra', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      token: null,
      user: {
        sub: 'u1',
        email: 'a@x.com',
        role: 'ADMIN',
        organizationId: null,
      } as any,
    });
  });

  it('AC-01: "Exibir colunas" usa 32 px a partir de sm e no mínimo 44 px abaixo', async () => {
    await renderList();
    expect(
      heightContractProblems(
        screen.getByRole('button', { name: 'Exibir colunas' }).className,
        'compact',
      ),
    ).toEqual([]);
  });

  it('AC-01: "Agrupar por" usa o controle compacto (32 px a partir de sm, 44 px abaixo)', async () => {
    await renderList();
    const box = screen.getByRole('combobox', { name: 'Agrupar por' })
      .parentElement as HTMLElement;
    expect(heightContractProblems(box.className, 'compact')).toEqual([]);
  });

  it('AC-06: as tags de status e de prioridade da Lista não quebram em duas linhas (whitespace-nowrap)', async () => {
    const { container } = await renderList();
    const tags = container.querySelectorAll('[data-ticket-tag]');
    expect(tags.length).toBe(4);
    tags.forEach((tag) => expect(tag).toHaveClass('whitespace-nowrap'));
  });

  it('AC-06: a Lista segue com os nomes completos dos status, sem renomear', async () => {
    await renderList({
      tickets: [
        { ...ticketA, status: 'PENDING_APPROVAL' },
        { ...ticketB, status: 'PENDING_SANKHYA' },
      ],
    });
    expect(screen.getByText('Aguardando Aprovação')).toBeInTheDocument();
    expect(screen.getByText('Aguardando Sankhya')).toBeInTheDocument();
  });
});

describe('F3-10: SLA, linha por teclado e vazio da Lista', () => {
  const visits: string[] = [];
  function LocationProbe() {
    const location = useLocation();
    visits.push(location.pathname);
    return <div data-testid="location-probe">{location.pathname}</div>;
  }
  async function renderWithProbe(
    props: Partial<Parameters<typeof TicketList>[0]> = {},
  ) {
    const view = render(
      <MemoryRouter>
        <TicketList tickets={[ticketA, ticketB]} isLoading={false} {...props} />
        <LocationProbe />
      </MemoryRouter>,
    );
    await waitForList(props);
    return view;
  }

  beforeEach(() => {
    localStorage.clear();
    visits.length = 0;
    useAuthStore.setState({
      token: null,
      user: {
        sub: 'u1',
        email: 'a@x.com',
        role: 'ADMIN',
        organizationId: null,
      } as any,
    });
  });

  it('TKT-02: a coluna SLA aparece por padrão com o chip de resolução "vencido" do ticket estourado', async () => {
    await renderWithProbe({
      tickets: [{ ...ticketA, resolveSlaStatus: 'BREACHED' }, ticketB],
    });
    expect(
      screen.getByRole('columnheader', { name: 'SLA' }),
    ).toBeInTheDocument();
    const row = screen.getByText('Printer broken').closest('tr') as HTMLElement;
    expect(
      within(row).getByLabelText(/Resolução: vencido/),
    ).toBeInTheDocument();
  });

  it('TKT-02: mostra o chip de atendimento quando há estado e "Pausado" quando slaPausedAt está preenchido', async () => {
    await renderWithProbe({
      tickets: [
        {
          ...ticketA,
          responseSlaStatus: 'AT_RISK',
          slaPausedAt: '2026-01-01T12:00:00.000Z',
        },
        ticketB,
      ],
    });
    const row = screen.getByText('Printer broken').closest('tr') as HTMLElement;
    expect(
      within(row).getByLabelText(/Resposta: em risco/),
    ).toBeInTheDocument();
    expect(within(row).getByText('Pausado')).toBeInTheDocument();
    const other = screen.getByText('Email down').closest('tr') as HTMLElement;
    expect(within(other).queryByText('Pausado')).not.toBeInTheDocument();
  });

  it('TKT-02: quem já tinha preferência salva sem a coluna SLA passa a vê-la', async () => {
    serverPreference = {
      grid: { columnVisibility: { number: true, title: true } },
    };
    await renderWithProbe();
    expect(
      screen.getByRole('columnheader', { name: 'SLA' }),
    ).toBeInTheDocument();
  });

  it('TKT-04: a linha é focável e Enter nela abre o ticket, como o clique', async () => {
    const user = userEvent.setup();
    await renderWithProbe();
    const row = screen.getByText('Email down').closest('tr') as HTMLElement;
    expect(row).toHaveAttribute('tabindex', '0');
    row.focus();
    expect(row).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t2',
    );
  });

  it('TKT-04: Enter no link do número abre o ticket uma vez só (a linha não duplica)', async () => {
    const user = userEvent.setup();
    await renderWithProbe();
    const row = screen.getByText('Email down').closest('tr') as HTMLElement;
    expect(row).toHaveAttribute('tabindex', '0');
    visits.length = 0;
    screen.getByRole('link', { name: 'AP-2026-0002' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t2',
    );
    expect(visits).toHaveLength(1);
  });

  it('TKT-04: a linha documenta o atalho em texto acessível', async () => {
    await renderWithProbe();
    const row = screen.getByText('Email down').closest('tr') as HTMLElement;
    expect(row).toHaveAttribute('aria-keyshortcuts', 'Enter');
  });

  it('TKT-06: "Abrir chamado" leva à tela de novo chamado', async () => {
    const user = userEvent.setup();
    await renderWithProbe({ tickets: [] });
    await user.click(screen.getByRole('button', { name: 'Abrir chamado' }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/new',
    );
  });

  it('TKT-06: com filtros ativos o vazio diz "Nenhum chamado encontrado" e oferece "Redefinir filtros"', async () => {
    const user = userEvent.setup();
    const onResetFilters = vi.fn();
    await renderWithProbe({ tickets: [], hasFilters: true, onResetFilters });
    expect(screen.getByText('Nenhum chamado encontrado')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Abrir chamado' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Redefinir filtros' }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });
});

describe('F3-11: menu de colunas, grupos e cartões da Lista', () => {
  const originalMatchMedia = window.matchMedia;
  function mockViewport(narrow: boolean) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: narrow && query.includes('max-width'),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
        onchange: null,
      }),
    });
  }

  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      token: null,
      user: {
        sub: 'u1',
        email: 'a@x.com',
        role: 'ADMIN',
        organizationId: null,
      } as any,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('TKT-11: "Exibir colunas" expõe aria-controls e aria-expanded, e Esc fecha o menu devolvendo o foco ao botão', async () => {
    const user = userEvent.setup();
    await renderList();
    const button = screen.getByRole('button', { name: 'Exibir colunas' });
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls');
    expect(
      screen.getByRole('checkbox', { name: 'Responsável' }),
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('checkbox', { name: 'Responsável' }),
    ).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('TKT-11: Esc com o foco numa caixa do menu fecha o menu e o foco volta ao botão', async () => {
    const user = userEvent.setup();
    await renderList();
    const button = screen.getByRole('button', { name: 'Exibir colunas' });
    await user.click(button);
    await user.click(screen.getByRole('checkbox', { name: 'Responsável' }));

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('checkbox', { name: 'Responsável' }),
    ).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('TKT-11: clique fora do menu fecha o menu; clique dentro não', async () => {
    const user = userEvent.setup();
    await renderList();
    const button = screen.getByRole('button', { name: 'Exibir colunas' });
    await user.click(button);

    await user.click(screen.getByRole('checkbox', { name: 'Responsável' }));
    expect(button).toHaveAttribute('aria-expanded', 'true');

    await user.click(document.body);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('checkbox', { name: 'Responsável' }),
    ).not.toBeInTheDocument();
  });

  it('TKT-12: com "Agrupar por" Status os dois grupos iniciam expandidos, sem clique', async () => {
    const user = userEvent.setup();
    await renderList();
    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'status',
    );

    expect(screen.getByText('AP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('AP-2026-0002')).toBeInTheDocument();
  });

  it('TKT-12: a preferência já salva com agrupamento abre com os grupos expandidos', async () => {
    serverPreference = { groupBy: 'status' };
    await renderList();
    expect(screen.getByText('AP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('AP-2026-0002')).toBeInTheDocument();
  });

  it('TKT-12: "Recolher tudo" fecha todos os grupos e "Expandir tudo" abre todos', async () => {
    const user = userEvent.setup();
    await renderList();
    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'status',
    );

    await user.click(screen.getByRole('button', { name: 'Recolher tudo' }));
    expect(screen.queryByText('AP-2026-0001')).not.toBeInTheDocument();
    expect(screen.queryByText('AP-2026-0002')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expandir tudo' }));
    expect(screen.getByText('AP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('AP-2026-0002')).toBeInTheDocument();
  });

  it('TKT-12: sem agrupamento não há ação de expandir/recolher tudo', async () => {
    await renderList();
    expect(
      screen.queryByRole('button', { name: /recolher tudo|expandir tudo/i }),
    ).not.toBeInTheDocument();
  });

  it('abre os controles de Organizar lista pelo teclado sem perder a ordenação ao recolher', async () => {
    mockViewport(true);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TicketList tickets={[ticketA]} isLoading={false} />
      </MemoryRouter>,
    );
    const toggle = await screen.findByRole('button', {
      name: 'Organizar lista',
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('combobox', { name: 'Agrupar por' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent(ticketA.title);
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const field = screen.getByRole('combobox', { name: 'Ordenar por' });
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: 'Título' }));
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('listitem')).toHaveTextContent(ticketA.title);
    await user.click(toggle);
    expect(
      screen.getByRole('combobox', { name: 'Ordenar por' }),
    ).toHaveTextContent('Título');
  });

  it('TKT-14: em tela estreita a Lista vira cartões com número, título, status e SLA, sem tabela', async () => {
    mockViewport(true);
    await renderList({
      tickets: [{ ...ticketA, resolveSlaStatus: 'BREACHED' }, ticketB],
    });

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    const first = within(cards[0]);
    expect(
      first.getByRole('link', { name: 'AP-2026-0001' }),
    ).toBeInTheDocument();
    expect(first.getByText('Printer broken')).toBeInTheDocument();
    expect(first.getByText('Aberto')).toBeInTheDocument();
    expect(first.getByLabelText(/Resolução: vencido/)).toBeInTheDocument();
  });

  it('TKT-14: o cartão abre o ticket por Enter, como a linha da tabela', async () => {
    mockViewport(true);
    const user = userEvent.setup();
    function Probe() {
      const location = useLocation();
      return <div data-testid="location-probe">{location.pathname}</div>;
    }
    render(
      <MemoryRouter>
        <TicketList tickets={[ticketA, ticketB]} isLoading={false} />
        <Probe />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: 'Organizar lista' });
    const card = screen.getAllByRole('listitem')[1];
    card.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/tickets/t2',
    );
  });

  it('TKT-14: em tela estreita o agrupamento também mostra cartões sob o cabeçalho do grupo', async () => {
    mockViewport(true);
    const user = userEvent.setup();
    await renderList();
    await user.selectOptions(
      screen.getByLabelText(/agrupar por/i, { selector: 'select' }),
      'organization',
    );

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: /Acme \(1\)/ }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('TKT-14: nos cartões "Ordenar por" lista as colunas ordenáveis e reflete a ordenação atual', async () => {
    mockViewport(true);
    await renderList({ sortBy: 'title', sortDir: 'desc' });

    const field = screen.getByLabelText('Ordenar por', { selector: 'select' });
    expect(field).toHaveValue('title');
    const labels = Array.from(field.querySelectorAll('option')).map(
      (o) => o.textContent,
    );
    for (const label of [
      'Número',
      'Título',
      'Prioridade',
      'Status',
      'Responsável',
      'Criado em',
      'Atualizado em',
    ]) {
      expect(labels).toContain(label);
    }
    expect(labels).toContain('Cliente');
    expect(
      screen.getByLabelText('Direção da ordenação', { selector: 'select' }),
    ).toHaveValue('desc');
  });

  it('TKT-14: nos cartões escolher o campo e a direção chama onSortChange', async () => {
    mockViewport(true);
    const onSortChange = vi.fn();
    const user = userEvent.setup();
    await renderList({ onSortChange, sortBy: 'title', sortDir: 'asc' });

    await user.selectOptions(
      screen.getByLabelText('Ordenar por', { selector: 'select' }),
      'status',
    );
    expect(onSortChange).toHaveBeenLastCalledWith('status', 'asc');

    await user.selectOptions(
      screen.getByLabelText('Direção da ordenação', { selector: 'select' }),
      'desc',
    );
    expect(onSortChange).toHaveBeenLastCalledWith('status', 'desc');
  });

  it('TKT-14: nos cartões "Exibir colunas" não aparece; na tabela continua', async () => {
    mockViewport(true);
    const narrow = await renderList();
    expect(
      screen.queryByRole('button', { name: 'Exibir colunas' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Agrupar por' }),
    ).toBeInTheDocument();
    narrow.unmount();

    mockViewport(false);
    await renderList();
    expect(
      screen.getByRole('button', { name: 'Exibir colunas' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: 'Ordenar por' }),
    ).not.toBeInTheDocument();
  });

  it('TKT-14: em tela larga a tabela permanece e não há cartões', async () => {
    mockViewport(false);
    await renderList();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('DS-27b (issue 706): em tela larga a tabela tem nome e fica na região rolável do DS, com 720 px de largura mínima', async () => {
    mockViewport(false);
    await renderList();
    const table = screen.getByRole('table');
    expect(table).toHaveAccessibleName('Chamados');
    expect(table).toHaveClass('min-w-[720px]', 'sm:min-w-[720px]');
    expect(table).not.toHaveClass('sm:min-w-[600px]');
    const scrollRegion = table.parentElement as HTMLElement;
    expect(scrollRegion).toHaveAttribute('role', 'region');
    expect(scrollRegion).toHaveAccessibleName('Chamados (rolagem horizontal)');
    expect(scrollRegion).toHaveAttribute('tabindex', '0');
    expect(scrollRegion.parentElement).toHaveClass(
      'border',
      'border-gray-200',
      'rounded-[var(--radius-control)]',
    );
    expect(screen.getAllByRole('region')).toHaveLength(1);
  });
});
