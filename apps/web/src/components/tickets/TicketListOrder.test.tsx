import { COLUMNS } from './ticketListColumns';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore, type Role } from '../../stores/authStore';
import { TicketList } from './TicketList';

vi.mock('../../lib/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));
const preferences = new Map<string, unknown>();
const url = '/me/screen-preferences/tickets-list';
const tickets = ['Impressora', 'Internet'].map((title, i) => ({
  id: String(i),
  protocol: 'AP-00' + i,
  title,
  description: '',
  status: 'OPEN' as const,
  priority: 'HIGH' as const,
  requesterId: 'r',
  agentId: null,
  serviceDeskId: 'desk',
  responseDeadline: null,
  resolveDeadline: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}));
afterEach(() => {
  cleanup();
  preferences.clear();
  vi.resetAllMocks();
  useAuthStore.setState({ user: null });
});

async function openList(sub = 'ana', role: Role = 'ADMIN') {
  useAuthStore.setState({ user: { sub, role, email: sub + '@example.org' } });
  vi.mocked(api.get).mockImplementation(async () => ({
    data: preferences.get(sub) ?? {},
  }));
  vi.mocked(api.put).mockImplementation(async (_, body) => {
    preferences.set(sub, body);
    return { data: body };
  });
  const onSortChange = vi.fn();
  const view = render(
    <MemoryRouter>
      <TicketList
        tickets={tickets}
        isLoading={false}
        onSortChange={onSortChange}
      />
    </MemoryRouter>,
  );
  await screen.findByRole('columnheader', { name: 'Número' });
  return { ...view, onSortChange };
}

const labels = () =>
  screen.getAllByRole('columnheader').map((c) => c.textContent);
function drag(from: string, to: string, side: 'before' | 'after' | 'cancel') {
  const source = screen.getByRole('columnheader', { name: from });
  const target = screen.getByRole('columnheader', { name: to });
  expect(source).toHaveAttribute('draggable', 'true');
  const dataTransfer = { setData: vi.fn() };
  fireEvent.dragStart(source, { dataTransfer });
  const rect = vi
    .spyOn(target, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(100, 0, 100, 40));
  function send(type: string) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: side === 'after' ? 180 : 120,
    });
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
    fireEvent(target, event);
  }
  send('dragover');
  if (side !== 'cancel') {
    expect(target).toHaveAttribute('data-drop-side', side);
    send('drop');
  }
  fireEvent.dragEnd(source, { dataTransfer });
  rect.mockRestore();
  expect(document.querySelector('[data-drop-side]')).toBeNull();
}

it('move títulos e valores e recupera a ordem de cada usuário', async () => {
  const first = await openList();
  drag('Número', 'Cliente', 'after');
  expect(labels().slice(0, 3)).toEqual(['Título', 'Cliente', 'Número']);
  for (const [i, row] of screen.getAllByRole('row').slice(1).entries()) {
    const cells = within(row).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent(tickets[i].title);
    expect(cells[2]).toHaveTextContent(tickets[i].protocol);
  }
  drag('Número', 'Cliente', 'before');
  expect(first.onSortChange).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      url,
      expect.objectContaining({
        grid: expect.objectContaining({
          columnOrder: expect.arrayContaining(['title', 'number', 'client']),
        }),
      }),
    ),
  );
  first.unmount();
  const other = await openList('bia');
  expect(labels().slice(0, 3)).toEqual(['Número', 'Título', 'Cliente']);
  other.unmount();
  await openList();
  expect(labels().slice(0, 3)).toEqual(['Título', 'Número', 'Cliente']);
});

it('ignora IDs obsoletos, duplicados e restritos antes de gravar a ordem', async () => {
  preferences.set('cliente', {
    grid: {
      columnOrder: [
        'requesterPhone',
        'client',
        'client',
        'obsolete',
        'requesterExtension',
      ],
      columnVisibility: { requesterPhone: true, requesterExtension: true },
    },
  });
  const view = await openList('cliente', 'CLIENT');
  expect(labels().slice(0, 3)).toEqual(['Cliente', 'Número', 'Título']);
  expect(labels().join()).not.toMatch(/Telefone|Ramal/);
  drag('Título', 'Número', 'before');
  view.unmount();
  const order = vi.mocked(api.put).mock.calls[0][1] as {
    grid: { columnOrder: string[] };
  };
  expect(order.grid.columnOrder).not.toEqual(
    expect.arrayContaining(['requesterPhone']),
  );
  expect(order.grid.columnOrder).not.toContain('requesterExtension');
  expect(order.grid.columnOrder).not.toContain('obsolete');
  expect(new Set(order.grid.columnOrder).size).toBe(
    order.grid.columnOrder.length,
  );
});

it('preserva a posição da coluna oculta e permite reexibi-la', async () => {
  const user = userEvent.setup();
  const first = await openList();
  drag('Status', 'Título', 'before');
  await user.click(screen.getByRole('button', { name: 'Exibir colunas' }));
  await user.click(screen.getByRole('checkbox', { name: 'Status' }));
  expect(labels()).not.toContain('Status');
  first.unmount();
  await openList();
  await user.click(screen.getByRole('button', { name: 'Exibir colunas' }));
  await user.click(screen.getByRole('checkbox', { name: 'Status' }));
  expect(labels().slice(0, 3)).toEqual(['Número', 'Status', 'Título']);
});

it('não grava cancelamento ou posição inalterada e mantém a ordenação por clique', async () => {
  const view = await openList();
  drag('Cliente', 'Número', 'cancel');
  drag('Número', 'Título', 'before');
  fireEvent.click(screen.getByRole('button', { name: 'Título' }));
  expect(view.onSortChange).toHaveBeenCalledWith('title', 'asc');
  view.unmount();
  expect(api.put).not.toHaveBeenCalled();
});

it('ajusta a largura após mover, sem ordenar, e recupera a medida', async () => {
  const view = await openList();
  drag('Título', 'Número', 'before');
  const title = () => screen.getByRole('columnheader', { name: 'Título' });
  vi.spyOn(title(), 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 260, 40),
  );
  const handle = screen.queryByTestId('ez-entity-grid-resize-handle-title');
  expect(handle).toBeInTheDocument();
  fireEvent.mouseDown(handle!, { clientX: 260 });
  fireEvent.mouseMove(document, { clientX: 338 });
  expect(title()).toHaveStyle({ width: '338px' });
  fireEvent.mouseUp(document, { clientX: 310 });
  expect(view.onSortChange).not.toHaveBeenCalled();
  view.unmount();
  await openList();
  expect(labels()[0]).toBe('Título');
  expect(title()).toHaveStyle({ width: '310px' });
});

it('restaura largura, ordem e visibilidade preservando o agrupamento', async () => {
  preferences.set('ana', {
    groupBy: 'status',
    grid: {
      columnOrder: ['title', 'number'],
      columnVisibility: { client: false },
      columnSizing: { title: 310 },
    },
  });
  const view = await openList();
  expect(labels()).not.toContain('Cliente');
  const reset = screen.queryByRole('button', { name: 'Restaurar colunas' });
  expect(reset).toBeInTheDocument();
  fireEvent.click(reset!);
  view.unmount();
  expect(preferences.get('ana')).toMatchObject({ groupBy: 'status' });
  await openList();
  expect(labels().slice(0, 3)).toEqual(['Número', 'Título', 'Cliente']);
  expect(screen.getByRole('columnheader', { name: 'Título' }).style.width).toBe(
    '',
  );
});

it.each([
  ['Cliente', 'organizationName'],
  ['Origem', 'source'],
  ['Estágio', 'stageName'],
])('ordena por %s em ambas as direções', async (name, field) => {
  const view = await openList();
  const header = screen.getByRole('columnheader', { name });
  const button = within(header).queryByRole('button');
  expect(button).toBeInTheDocument();
  for (const dir of ['asc', 'desc']) {
    fireEvent.click(button!);
    expect(view.onSortChange).toHaveBeenLastCalledWith(field, dir);
    expect(header).toHaveAttribute('aria-sort', dir + 'ending');
  }
});

it('desfaz a restauração de colunas e mantém o agrupamento após reabrir', async () => {
  preferences.set('ana', {
    groupBy: 'status',
    grid: {
      columnOrder: ['title', 'number'],
      columnVisibility: { client: false },
      columnSizing: { title: 310 },
    },
  });
  const view = await openList();
  fireEvent.click(screen.getByRole('button', { name: 'Restaurar colunas' }));
  expect(labels()[0]).toBe('Número');
  const undo = screen.queryByRole('button', { name: /Desfazer/ });
  expect(undo).toBeInTheDocument();
  fireEvent.click(undo!);
  view.unmount();
  await openList();
  expect(labels()[0]).toBe('Título');
  expect(labels()).not.toContain('Cliente');
  expect(screen.getByRole('columnheader', { name: 'Título' })).toHaveStyle({
    width: '310px',
  });
  expect(preferences.get('ana')).toMatchObject({ groupBy: 'status' });
});

it('mostra cliente, prioridade e prazo legível no cartão sem depender de hover', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  try {
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    render(
      <MemoryRouter>
        <TicketList
          isLoading={false}
          tickets={[
            {
              ...tickets[0],
              priority: 'CRITICAL',
              requester: {
                id: 'r',
                name: 'Ana',
                email: 'ana@example.org',
                organizationId: 'o',
                organization: { id: 'o', name: 'Aurora' },
              },
              responseSlaStatus: 'BREACHED',
              responseDeadline: new Date(
                Date.now() - 4 * 86400000,
              ).toISOString(),
            },
            tickets[1],
          ]}
        />
      </MemoryRouter>,
    );
    const [card, other] = await screen.findAllByRole('listitem');
    expect.soft(card).toHaveTextContent('Aurora');
    expect.soft(card).toHaveTextContent('Crítica');
    expect.soft(card).toHaveTextContent('Resposta vencida há 4 dias');
    expect(other).not.toHaveTextContent('Aurora');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('descarta o desfazer após outra edição das colunas', async () => {
  await openList();
  fireEvent.click(screen.getByRole('button', { name: 'Restaurar colunas' }));
  expect(
    screen.getByRole('button', { name: 'Desfazer restauração' }),
  ).toBeVisible();
  drag('Título', 'Número', 'before');
  expect(labels()[0]).toBe('Título');
  expect(
    screen.queryByRole('button', { name: /Desfazer/ }),
  ).not.toBeInTheDocument();
});

const showColumns = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Exibir colunas' }));
const checkbox = (name: string) => screen.getByRole('checkbox', { name });

it('impede ocultar a última coluna e explica o limite', async () => {
  await openList();
  showColumns();
  for (const name of labels().slice(1)) fireEvent.click(checkbox(name!));
  expect(checkbox('Número')).toBeDisabled();
  expect(
    screen.getByText('Mantenha pelo menos uma coluna visível.'),
  ).toBeVisible();
  fireEvent.click(checkbox('Cliente'));
  expect(checkbox('Número')).toBeEnabled();
});

it('recupera Número em preferências vazias após aplicar permissões, sem gravar na leitura', async () => {
  preferences.set('ana', {
    grid: {
      columnVisibility: Object.fromEntries(
        COLUMNS.map((col) => [col.id, Boolean(col.staffOnly)]),
      ),
    },
  });
  useAuthStore.setState({
    user: { sub: 'ana', role: 'CLIENT', email: 'ana@example.org' },
  });
  vi.mocked(api.get).mockResolvedValue({ data: preferences.get('ana') });
  render(
    <MemoryRouter>
      <TicketList tickets={tickets} isLoading={false} />
    </MemoryRouter>,
  );
  await screen.findByRole('table');
  expect(
    screen.queryAllByRole('columnheader').map((h) => h.textContent),
  ).toEqual(['Número']);
  showColumns();
  expect(checkbox('Número')).toBeChecked();
  expect(api.put).not.toHaveBeenCalled();
  fireEvent.click(checkbox('Cliente'));
  expect(labels()).toEqual(['Número', 'Cliente']);
});

it('sinaliza títulos ordenáveis e permite limpar a ordem da coluna oculta', async () => {
  const { onSortChange } = await openList();
  const button = screen.getByRole('button', { name: 'Prioridade' });
  expect.soft(button).toHaveClass('decoration-dotted');
  fireEvent.click(button);
  showColumns();
  fireEvent.click(checkbox('Prioridade'));
  showColumns();
  expect(labels()).not.toContain('Prioridade');
  expect(screen.queryByText('Prioridade · crescente')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Limpar ordenação' }));
  expect(onSortChange).toHaveBeenLastCalledWith(undefined, undefined);
  expect(screen.queryByText('Prioridade · crescente')).not.toBeInTheDocument();
  expect(labels()).not.toContain('Prioridade');
});

it('move com Alt e setas, conserva foco, limites e espaços ocultos após reabrir', async () => {
  preferences.set('ana', { grid: { columnVisibility: { title: false } } });
  const view = await openList();
  showColumns();
  const client = checkbox('Cliente');
  client.focus();
  fireEvent.keyDown(client, { key: 'ArrowUp', altKey: true });
  expect(labels().slice(0, 2)).toEqual(['Cliente', 'Número']);
  expect(client).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent(
    'Cliente na posição 1 de 7',
  );
  fireEvent.keyDown(client, { key: 'ArrowUp', altKey: true });
  fireEvent.keyDown(client, { key: 'ArrowDown' });
  expect(labels()[0]).toBe('Cliente');
  expect(view.onSortChange).not.toHaveBeenCalled();
  view.unmount();
  await openList();
  showColumns();
  fireEvent.click(checkbox('Título'));
  expect(labels().slice(0, 3)).toEqual(['Cliente', 'Título', 'Número']);
});

it('liga o botão ao grupo de caixas sem anunciar menu de comandos', async () => {
  await openList();
  showColumns();
  const button = screen.getByRole('button', { name: 'Exibir colunas' });
  const group = screen.getByRole('group', { name: 'Colunas visíveis' });
  expect(button).toHaveAttribute('aria-controls', group.id);
  expect(button).not.toHaveAttribute('aria-haspopup');
  expect(within(group).getByRole('status')).toHaveTextContent(
    '8 de 19 colunas visíveis',
  );
});

it('fecha o seletor ao sair por Tab sem puxar o foco de volta', async () => {
  await openList();
  const user = userEvent.setup();
  showColumns();
  const boxes = screen.getAllByRole('checkbox');
  boxes.at(-1)!.focus();
  await user.tab();
  expect(
    screen.getByRole('button', { name: 'Restaurar colunas' }),
  ).toHaveFocus();
  expect(
    screen.queryByRole('group', { name: 'Colunas visíveis' }),
  ).not.toBeInTheDocument();
});

it('permite pular o cabeçalho para o primeiro resultado sem abrir o chamado', async () => {
  await openList();
  const skip = screen.queryByRole('button', { name: 'Ir para os resultados' });
  expect(skip).toBeInTheDocument();
  fireEvent.click(skip!);
  expect(screen.getByText('Impressora').closest('tr')).toHaveFocus();
});

it('mostra no cartão o valor da coluna de ordenação que não faz parte do resumo', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  try {
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    render(
      <MemoryRouter>
        <TicketList
          isLoading={false}
          sortBy="serviceDeskName"
          tickets={[
            {
              ...tickets[0],
              serviceDesk: { id: 'desk', name: 'Suporte Geral' },
            },
          ]}
        />
      </MemoryRouter>,
    );
    const card = await screen.findByRole('listitem');
    expect(card).toHaveTextContent('Suporte Geral');
    fireEvent.click(screen.getByRole('button', { name: 'Organizar lista' }));
    await userEvent
      .setup()
      .selectOptions(
        screen.getByLabelText('Ordenar por', { selector: 'select' }),
        '',
      );
    expect(card).not.toHaveTextContent('Suporte Geral');
  } finally {
    vi.unstubAllGlobals();
  }
});
