import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { CreateTicketPage } from './CreateTicketPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../stores/authStore', () => ({
  useAuthStore: vi.fn(() => ({
    email: 'user@e2e.invalid',
    sub: 'user',
    role: 'ADMIN',
  })),
}));

const customers = [
  { id: 'a', name: 'Acme' },
  { id: 'b', name: 'Beta' },
];
const service = {
  id: 'service',
  title: 'Liberar VPN',
  defaultServiceDeskId: 'desk',
  defaultPriority: 'MEDIUM',
};
const submit = () => screen.getByRole('button', { name: /abrir chamado/i });
const description = () =>
  screen
    .getByTestId('ticket-description')
    .querySelector('[contenteditable="true"]') as HTMLElement;
const allowed = { isAdmin: true, isRbacPermissionOnly: false, permissions: [] };
const flag = 'ticket-commercial-organization-on-create';

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.post).mockResolvedValue({ data: { id: 'ticket' } });
});

async function form({
  catalog = false,
  enabled = true,
  permissions = allowed as
    | { isAdmin: boolean; isRbacPermissionOnly: boolean; permissions: string[] }
    | Promise<never>,
  global = false,
  loadingDesks = false,
} = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const user = userEvent.setup();
  vi.mocked(api.get).mockImplementation(async (url) => {
    const responses: Record<string, unknown> = {
      '/auth/me': permissions,
      '/feature-flags': { [flag]: enabled },
      '/organizations': customers,
      '/catalog': catalog
        ? [{ id: 'group', name: 'Acesso', items: [service] }]
        : [],
      '/service-desks': loadingDesks
        ? new Promise<never>(() => undefined)
        : [
            {
              id: 'desk',
              name: 'Suporte',
              organizations: global ? [] : customers,
            },
          ],
    };
    return { data: await (responses[url] ?? []) };
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CreateTicketPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await user.type(await screen.findByLabelText('Cliente'), 'Acm');
  await user.click(await screen.findByText('Acme'));
  if (catalog) {
    await user.click(
      await screen.findByRole('button', { name: /Liberar VPN/i }),
    );
    expect(await screen.findByLabelText('Cliente')).toBeDisabled();
  } else {
    await user.type(
      await screen.findByLabelText(/título \(assunto\)/i),
      'Sem catálogo',
    );
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    await user.selectOptions(
      screen.getByLabelText(/^mesa/i, { selector: 'select' }),
      'desk',
    );
  }
  description().innerHTML = '<p>Manter descrição</p>';
  description().dispatchEvent(new Event('input', { bubbles: true }));
  return { user, client };
}

it('envia somente a empresa comercial escolhida na abertura em branco', async () => {
  const { user } = await form();
  await user.click(submit());
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
  const payload = vi.mocked(api.post).mock.calls[0][1];
  expect(payload).toMatchObject({
    commercialOrganizationId: 'a',
    semCatalogo: true,
  });
  expect(payload).not.toHaveProperty('organizationId');
  expect(payload).not.toHaveProperty('requesterId');
  expect(screen.getByText(/empresa comercial/i)).toBeInTheDocument();
});

it('permite corrigir cliente do catálogo após recusa sem apagar o rascunho ou reenviar', async () => {
  const { user } = await form({ catalog: true });
  vi.mocked(api.post).mockRejectedValueOnce({
    response: { data: { message: 'Empresa indisponível para esta mesa.' } },
  });
  await user.click(submit());
  await screen.findByText('Empresa indisponível para esta mesa.');
  await user.click(screen.getByRole('button', { name: /trocar cliente/i }));
  const input = screen.getByRole('combobox', { name: 'Cliente' });
  expect(input).toHaveFocus();
  await user.type(input, 'Beta');
  await user.click(await screen.findByText('Beta'));
  expect(screen.getByLabelText(/título \(assunto\)/i)).toHaveValue(
    service.title,
  );
  expect(description()).toHaveTextContent('Manter descrição');
  expect(api.post).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: 'Salvar e criar novo' }));
  await waitFor(() =>
    expect(api.post).toHaveBeenLastCalledWith(
      '/tickets',
      expect.objectContaining({
        catalogItemId: 'service',
        commercialOrganizationId: 'b',
      }),
    ),
  );
  await waitFor(() =>
    expect(screen.getByLabelText('Cliente')).toHaveValue('Beta'),
  );
  await waitFor(() =>
    expect(description()).not.toHaveTextContent('Manter descrição'),
  );
  expect(screen.getByLabelText('Cliente')).toHaveValue('Beta');
});

it.each([
  { enabled: false },
  { permissions: { ...allowed, isRbacPermissionOnly: true, permissions: [] } },
  {
    permissions: {
      ...allowed,
      isRbacPermissionOnly: true,
      permissions: ['MANAGE_BILLING', 'VIEW_ORGANIZATION_SERVICE_DESKS'],
    },
  },
])(
  'mantém filtro sem atribuição quando a escolha está indisponível %j',
  async (options) => {
    const { user } = await form(options);
    expect(screen.getByText(/apenas.*filtr/i)).toBeInTheDocument();
    await user.click(submit());
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.post).mock.calls[0][1]).not.toHaveProperty(
      'commercialOrganizationId',
    );
  },
);

it('exige resolver a escolha em mesa global', async () => {
  const { user } = await form({ global: true });
  await user.click(submit());
  expect(
    await screen.findByText(/sem vínculo|não está vinculad/i),
  ).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});

it('aguarda permissão antes de enviar uma seleção', async () => {
  const { user } = await form({
    permissions: new Promise<never>(() => undefined),
  });
  expect(submit()).toBeDisabled();
  await user.click(submit());
  expect(api.post).not.toHaveBeenCalled();
});

it('não perde a intenção comercial se a permissão for revogada', async () => {
  const { user, client } = await form({ catalog: true });
  expect(await screen.findByText(/empresa comercial/i)).toBeInTheDocument();
  client.setQueryData(['auth', 'me', 'permissions'], {
    ...allowed,
    isRbacPermissionOnly: true,
  });
  await screen.findByText(/permissão|indisponível/i);
  await user.click(submit());
  expect(api.post).not.toHaveBeenCalled();
});

it('aguarda a mesa do catálogo antes de avisar sobre o vínculo', async () => {
  await form({ catalog: true, loadingDesks: true });
  expect(submit()).toBeDisabled();
  expect(screen.queryByText(/não está vinculado/i)).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /trocar cliente/i }),
  ).not.toBeInTheDocument();
});
