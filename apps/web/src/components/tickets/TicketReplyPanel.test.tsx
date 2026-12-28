import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { TicketReplyPanel } from './TicketReplyPanel';

vi.mock('../../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));

const renderPanel = (permissions: string[]) => {
  vi.mocked(api.get).mockResolvedValue({
    data: { isAdmin: false, isRbacPermissionOnly: false, permissions },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TicketReplyPanel ticketId="t-1" />
    </QueryClientProvider>,
  );
};

describe('resposta na aba Comunicação (issue 904)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'u@example.com', role: 'CLIENT' },
    });
  });

  it('cliente sem permissão de publicar vê o aviso, sem formulário', async () => {
    renderPanel(['ACCESS_CLIENT_PORTAL']);
    expect(await screen.findByText(/não pode responder/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('quem pode publicar mantém o formulário', async () => {
    renderPanel(['VIEW_ADD_INTERNAL_COMMUNICATION']);
    expect(await screen.findByRole('textbox')).toBeInTheDocument();
    expect(screen.queryByText(/não pode responder/)).not.toBeInTheDocument();
  });
});
