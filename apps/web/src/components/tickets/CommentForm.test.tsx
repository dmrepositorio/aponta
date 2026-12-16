import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { CommentForm } from './CommentForm';

vi.mock('../../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

function setRole(role: 'CLIENT' | 'AGENT', sub = 'u-1') {
  useAuthStore.setState({
    token: 'fake.jwt.token',
    user: { sub, email: 'user@example.com', role },
  });
}

function renderForm(ticketId = 't-1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CommentForm ticketId={ticketId} />
    </QueryClientProvider>,
  );
}

describe('CommentForm (GH-448 DET-14)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    setRole('AGENT');
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/auth/me')
        return Promise.resolve({
          data: {
            id: 'u-1',
            isAdmin: false,
            isRbacPermissionOnly: false,
            permissions: [],
            canReleaseWorklogs: false,
            canViewTicketValues: false,
            canEditWorklogStartTime: false,
            canReleaseWorklogWithoutSchedule: false,
            canDeleteTickets: false,
          },
        });
      return Promise.resolve({ data: [] });
    });
    vi.mocked(api.post).mockResolvedValue({ data: { id: 'c-9' } });
  });

  it('Ctrl+Enter publica o comentário', async () => {
    const user = userEvent.setup();
    renderForm();

    const textarea = screen.getByLabelText(/adicionar um comentário/i);
    await user.type(textarea, 'Resposta rápida');
    await user.keyboard('{Control>}{Enter}{/Control}');

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/tickets/t-1/comments', {
        content: 'Resposta rápida',
        isInternal: false,
      });
    });
  });

  it('Enter sozinho não publica (só quebra linha)', async () => {
    const user = userEvent.setup();
    renderForm();

    const textarea = screen.getByLabelText(/adicionar um comentário/i);
    await user.type(textarea, 'linha 1{Enter}linha 2');

    expect(api.post).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('linha 1\nlinha 2');
  });

  it('com Nota interna marcada o campo indica que o cliente não vê e muda de aparência', async () => {
    const user = userEvent.setup();
    renderForm();

    const textarea = screen.getByLabelText(/adicionar um comentário/i);
    expect(screen.queryByText(/cliente não vê/i)).not.toBeInTheDocument();
    expect(textarea.closest('form')).not.toHaveAttribute('data-internal');

    // Checkbox aparece após /auth/me carregar (useTicketCapabilities — #557).
    await user.click(
      await screen.findByRole('checkbox', { name: /nota interna/i }),
    );

    expect(screen.queryByText(/cliente não vê/i)).toBeInTheDocument();
    expect(textarea.closest('form')).toHaveAttribute('data-internal', 'true');
    expect(textarea).toHaveAccessibleDescription(/cliente não vê/i);
  });

  it('preserva o rascunho por ticket em sessionStorage ao remontar o formulário', async () => {
    const user = userEvent.setup();
    const first = renderForm('t-1');
    await user.type(
      screen.getByLabelText(/adicionar um comentário/i),
      'rascunho em andamento',
    );
    first.unmount();

    renderForm('t-1');
    expect(screen.getByLabelText(/adicionar um comentário/i)).toHaveValue(
      'rascunho em andamento',
    );
  });

  it('o rascunho de um ticket não aparece em outro ticket', async () => {
    const user = userEvent.setup();
    const first = renderForm('t-1');
    await user.type(
      screen.getByLabelText(/adicionar um comentário/i),
      'só do t-1',
    );
    first.unmount();

    renderForm('t-2');
    expect(screen.getByLabelText(/adicionar um comentário/i)).toHaveValue('');
  });

  it('descarta o rascunho depois de publicar com sucesso', async () => {
    const user = userEvent.setup();
    const first = renderForm('t-1');
    await user.type(
      screen.getByLabelText(/adicionar um comentário/i),
      'vai ser publicado',
    );
    await user.click(
      screen.getByRole('button', { name: /publicar comentário/i }),
    );
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByLabelText(/adicionar um comentário/i)).toHaveValue(''),
    );
    first.unmount();

    renderForm('t-1');
    expect(screen.getByLabelText(/adicionar um comentário/i)).toHaveValue('');
  });

  it('rascunho do usuário A não aparece para o usuário B no mesmo ticket (troca de usuário sem recarregar)', async () => {
    const user = userEvent.setup();
    const first = renderForm('t-1');
    await user.type(
      screen.getByLabelText(/adicionar um comentário/i),
      'rascunho do A',
    );
    first.unmount();

    setRole('AGENT', 'u-2');
    renderForm('t-1');
    expect(screen.getByLabelText(/adicionar um comentário/i)).toHaveValue('');
  });

  it('sem usuário autenticado não grava rascunho', async () => {
    const user = userEvent.setup();
    useAuthStore.setState({ token: null, user: null });
    renderForm('t-1');
    await user.type(
      screen.getByLabelText(/adicionar um comentário/i),
      'sem login',
    );

    expect(
      Object.keys(window.sessionStorage).filter((k) =>
        k.startsWith('aponta:comment-draft:'),
      ),
    ).toEqual([]);
  });

  it('rascunho de nota interna não é guardado (o flag não é restaurado, então não pode virar comentário público)', async () => {
    const user = userEvent.setup();
    const first = renderForm('t-1');
    // Checkbox aparece após /auth/me carregar (useTicketCapabilities — #557).
    await user.click(
      await screen.findByRole('checkbox', { name: /nota interna/i }),
    );
    await user.type(
      screen.getByLabelText(/adicionar um comentário/i),
      'segredo interno',
    );
    first.unmount();

    renderForm('t-1');
    expect(screen.getByLabelText(/adicionar um comentário/i)).toHaveValue('');
  });
});
