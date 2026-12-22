import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { TicketChecklist } from './TicketChecklist';

vi.mock('../../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const checklistWithItems = [
  {
    id: 'cl-1',
    title: 'Pré-resolução',
    items: [
      { id: 'i1', text: 'Reiniciar serviço', isCompleted: false },
      { id: 'i2', text: 'Confirmar com cliente', isCompleted: true },
    ],
  },
];

function renderComponent(ticketId = 't1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const checklist = (ticketId: string) => (
    <QueryClientProvider client={queryClient}>
      <TicketChecklist ticketId={ticketId} />
    </QueryClientProvider>
  );
  const view = render(checklist(ticketId));
  return (nextId: string) => view.rerender(checklist(nextId));
}

function pauseRequest(method: typeof api.post | typeof api.delete) {
  let finish!: () => void;
  const pending = new Promise<{ data: object }>((resolve) => {
    finish = () => resolve({ data: {} });
  });
  vi.mocked(method).mockReturnValueOnce(pending);
  return finish;
}

describe('TicketChecklist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the empty state with a button to create the first checklist', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [] });
    const finish = pauseRequest(api.post);
    const user = userEvent.setup();
    renderComponent();

    await waitFor(() => {
      expect(
        screen.getByText(/nenhum protocolo ou tarefa vinculada/i),
      ).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole('button', { name: /criar lista interna/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /criar lista interna/i }),
      ).toHaveAttribute('aria-busy', 'true');
      expect(api.post).toHaveBeenCalledWith('/tickets/t1/checklists', {
        title: 'Pré-resolução',
      });
    });
    finish();
  });

  it('renders the first checklist with its items, marking completed ones with strike-through', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: checklistWithItems });
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Reiniciar serviço')).toBeInTheDocument();
    });

    expect(screen.getByText('Confirmar com cliente')).toBeInTheDocument();
    expect(screen.getByText('Confirmar com cliente').className).toContain(
      'line-through',
    );
    expect(screen.getByText('Reiniciar serviço').className).not.toContain(
      'line-through',
    );
  });

  it('toggles an item completion via its checkbox', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: checklistWithItems });
    vi.mocked(api.patch).mockResolvedValue({ data: {} });
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Reiniciar serviço')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox', { hidden: true });
    checkboxes[0].dispatchEvent(new Event('click', { bubbles: true }));
    (checkboxes[0] as HTMLInputElement).click();

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/tickets/t1/checklists/cl-1/items/i1',
        { isCompleted: true },
      );
    });
  });

  async function openRemoval() {
    vi.mocked(api.get).mockResolvedValue({ data: checklistWithItems });
    const user = userEvent.setup();
    const switchTicket = renderComponent();
    const trash = await screen.findByRole('button', {
      name: 'Remover Reiniciar serviço',
    });
    await user.click(trash);
    return { user, trash, switchTicket };
  }

  it('oferece uma ação visível e permite cancelar pelo teclado sem remover', async () => {
    const { user, trash } = await openRemoval();
    expect(trash).not.toHaveClass('opacity-0');
    expect(trash).toHaveClass('ez-touch-target');
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      /Reiniciar serviço/,
    );
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trash).toHaveFocus();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('remove somente a tarefa confirmada e bloqueia repetição até terminar', async () => {
    const finish = pauseRequest(api.delete);
    const { user } = await openRemoval();
    expect(api.delete).not.toHaveBeenCalled();
    const confirm = screen.getByRole('button', { name: 'Remover' });
    await user.dblClick(confirm);
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Fechar diálogo' }),
    ).toBeDisabled();
    expect(screen.getByRole('dialog')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(api.delete).toHaveBeenCalledTimes(1);
    expect(api.delete).toHaveBeenCalledWith(
      '/tickets/t1/checklists/cl-1/items/i1',
    );
    finish();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('bloqueia o cancelamento no instante da confirmação', async () => {
    const finish = pauseRequest(api.delete);
    await openRemoval();
    const confirm = screen.getByRole('button', { name: 'Remover' });
    fireEvent.click(confirm);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(confirm).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('permite repetir a remoção após uma falha', async () => {
    vi.mocked(api.delete)
      .mockRejectedValueOnce(new Error())
      .mockResolvedValueOnce({ data: {} });
    const { user } = await openRemoval();
    const confirm = screen.getByRole('button', { name: 'Remover' });
    await user.click(confirm);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /tente novamente/i,
    );
    await user.click(confirm);
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(api.delete).toHaveBeenCalledTimes(2);
  });

  it('descarta a confirmação ao trocar de chamado mesmo com os mesmos IDs de tarefa', async () => {
    const { switchTicket } = await openRemoval();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    switchTicket('t2');
    await screen.findByText('Reiniciar serviço');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('adds a new pending item via the inline form', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: checklistWithItems });
    const finish = pauseRequest(api.post);
    const user = userEvent.setup();
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Reiniciar serviço')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/adicionar tarefa pendente/i);
    await user.type(input, 'Verificar logs');
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Adicionar item' }),
      ).toHaveAttribute('aria-busy', 'true');
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t1/checklists/cl-1/items',
        {
          text: 'Verificar logs',
        },
      );
    });
    finish();
  });

  it('keeps the submit button disabled when the input is empty', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: checklistWithItems });
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Reiniciar serviço')).toBeInTheDocument();
    });

    const submitButtons = screen.getAllByRole('button');
    const addButton = submitButtons.find(
      (b) => b.getAttribute('type') === 'submit',
    )!;
    expect(addButton).toBeDisabled();
  });
});
