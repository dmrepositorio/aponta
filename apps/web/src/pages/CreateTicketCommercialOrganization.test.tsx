import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { CreateTicketPage } from './CreateTicketPage';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

const REFUSAL =
  'Este cliente não pode ser a empresa comercial de um chamado nesta mesa';
const ASSIGNS = 'Este cliente será a empresa comercial do chamado.';
const FILTERS = /Serve só para filtrar/;

type Me = { permissions: string[]; isAdmin?: boolean } | 'carregando';

function openPage({ enabled = true, me }: { enabled?: boolean; me: Me }) {
  vi.mocked(api.get).mockImplementation((url: string) => {
    if (url === '/feature-flags')
      return Promise.resolve({
        data: { 'ticket-commercial-organization-on-create': enabled },
      });
    if (url === '/auth/me')
      return me === 'carregando'
        ? new Promise(() => undefined)
        : Promise.resolve({
            data: { isAdmin: false, isRbacPermissionOnly: true, ...me },
          });
    if (url === '/service-desks')
      return Promise.resolve({ data: [{ id: 'sd-1', name: 'Suporte N1' }] });
    if (url === '/organizations')
      return Promise.resolve({ data: [{ id: 'org-a', name: 'Empresa A' }] });
    return Promise.resolve({ data: [] });
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <CreateTicketPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillWithCompanyA(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Cliente'), 'Empresa');
  await user.click(await screen.findByRole('option', { name: 'Empresa A' }));
  await user.type(screen.getByLabelText(/título \(assunto\)/i), 'Relatório');
  await user.selectOptions(
    screen.getByLabelText(/^mesa/i, { selector: 'select' }),
    'sd-1',
  );
  const editable = screen
    .getByTestId('ticket-description')
    .querySelector('[contenteditable="true"]') as HTMLElement;
  editable.innerHTML = '<p>Novo campo.</p>';
  editable.dispatchEvent(new Event('input', { bubbles: true }));
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: /abrir chamado/i }));
const sentPayload = (attempt = 0) =>
  vi.mocked(api.post).mock.calls[attempt][1] as Record<string, unknown>;

// Issue 1051.
describe('empresa comercial na abertura do chamado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.post).mockResolvedValue({ data: { id: 't-1' } });
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: 'u@example.com', role: 'ADMIN' },
    });
  });

  it('quem tem autorização envia o cliente escolhido, sem o campo de filtro', async () => {
    const user = userEvent.setup();
    openPage({ me: { permissions: ['MANAGE_BILLING'] } });
    await fillWithCompanyA(user);
    expect(await screen.findByText(ASSIGNS)).toBeInTheDocument();
    await submit(user);
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(sentPayload().commercialOrganizationId).toBe('org-a');
    expect(sentPayload()).not.toHaveProperty('organizationId');
  });

  it.each([
    ['sem a permissão', true, true],
    ['com a funcionalidade desligada', false, false],
  ])('%s o cliente só filtra', async (_case, enabled, explains) => {
    const user = userEvent.setup();
    openPage({
      enabled,
      me: { permissions: enabled ? [] : ['MANAGE_BILLING'] },
    });
    await fillWithCompanyA(user);
    expect(screen.queryByText(FILTERS) !== null).toBe(explains);
    await submit(user);
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(sentPayload().commercialOrganizationId).toBeUndefined();
  });

  it('com a permissão ainda carregando não envia nem perde a escolha', async () => {
    const user = userEvent.setup();
    openPage({ me: 'carregando' });
    await fillWithCompanyA(user);
    await submit(user);
    expect(
      await screen.findByText(/permissões ainda estão carregando/),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('recusada, mantém o rascunho e só abre sem empresa se a pessoa pedir', async () => {
    const user = userEvent.setup();
    vi.mocked(api.post).mockRejectedValueOnce({
      response: { status: 400, data: { message: REFUSAL } },
    });
    openPage({ me: { permissions: ['MANAGE_BILLING'] } });
    await fillWithCompanyA(user);
    await submit(user);

    expect(await screen.findByText(REFUSAL)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Abrir sem definir a empresa comercial',
      }),
    );
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(/título \(assunto\)/i)).toHaveValue(
      'Relatório',
    );

    await submit(user);
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    expect(sentPayload(1).commercialOrganizationId).toBeUndefined();
  });
});
