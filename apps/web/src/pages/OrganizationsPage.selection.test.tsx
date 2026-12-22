import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { OrganizationsPage } from './OrganizationsPage';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

afterEach(() => {
  useAuthStore.setState({ token: null, user: null });
  vi.clearAllMocks();
});

function selectionOf(name: string) {
  const row = screen.getByText(name).closest('tr')!;
  return within(row).getByRole('checkbox', { name: 'Selecionar linha' });
}

async function selectClients(selected: string[]) {
  const user = userEvent.setup();
  useAuthStore.setState({
    token: 'fake-token',
    user: { sub: 'admin', email: 'admin@example.com', role: 'ADMIN' },
  });
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url === '/auth/me')
      return {
        data: {
          id: 'admin',
          isAdmin: true,
          permissions: ['MANAGE_CLIENTS_AND_RESOURCE_GROUPS'],
        },
      };
    if (url === '/organizations')
      return {
        data: [
          { id: 'org-a', name: 'Empresa A', _count: { users: 0 } },
          { id: 'org-b', name: 'Empresa B', _count: { users: 0 } },
        ],
      };
    if (url === '/me/screen-preferences/organizations') return { data: {} };
    if (url === '/users' || url === '/service-desks') return { data: [] };
    if (url === '/organizations/org-b')
      return {
        data: {
          id: 'org-b',
          name: 'Empresa B',
          users: [],
          contacts: [],
          addresses: [],
          agentGroups: [],
          serviceDesks: [],
        },
      };
    throw new Error(`Unexpected GET ${url}`);
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/organizations']}>
        <OrganizationsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('Empresa A');
  for (const name of selected) await user.click(selectionOf(name));
  expect(screen.getByTestId('ez-toolbar-delete-button')).toBeEnabled();
  return user;
}

async function filterToB(selected: string[]) {
  const user = await selectClients(selected);
  await user.click(screen.getByTestId('ez-toolbar-filter-panel-button'));
  await user.type(await screen.findByLabelText('Buscar Parceiro'), 'B');
  expect(screen.queryByText('Empresa A')).not.toBeInTheDocument();
  return user;
}

it('não transfere a seleção de A para B quando o filtro oculta apenas A', async () => {
  const user = await filterToB(['Empresa A']);
  expect(selectionOf('Empresa B')).not.toBeChecked();
  expect(screen.getByTestId('ez-toolbar-delete-button')).toBeDisabled();
  await user.clear(screen.getByLabelText('Buscar Parceiro'));
  expect(selectionOf('Empresa A')).not.toBeChecked();
});

it('preserva B selecionada e consulta a exclusão somente de B ao ocultar A', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: [] });
  const user = await filterToB(['Empresa A', 'Empresa B']);
  expect(selectionOf('Empresa B')).toBeChecked();
  await user.click(screen.getByTestId('ez-toolbar-delete-button'));
  await screen.findByRole('dialog');
  expect(api.post).toHaveBeenCalledWith('/organizations/deletion-check', {
    ids: ['org-b'],
  });
  expect(api.delete).not.toHaveBeenCalled();
});

it('não mantém exclusão habilitada sem marcas ao voltar do detalhe', async () => {
  const user = await filterToB(['Empresa B']);
  await user.click(screen.getByText('Empresa B'));
  await user.click(await screen.findByTestId('ez-toolbar-mode-toggle-button'));
  await screen.findByText('Empresa B');
  expect(selectionOf('Empresa B')).not.toBeChecked();
  expect(screen.getByTestId('ez-toolbar-delete-button')).toBeDisabled();
});

it('Próximo na lista não troca a empresa marcada para exclusão', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: [] });
  const user = await selectClients(['Empresa A']);
  await user.click(screen.getByTestId('ez-toolbar-next-button'));
  expect(selectionOf('Empresa A')).toBeChecked();
  expect(selectionOf('Empresa B')).not.toBeChecked();
  await user.click(screen.getByTestId('ez-toolbar-delete-button'));
  await screen.findByRole('dialog');
  expect(api.post).toHaveBeenCalledWith('/organizations/deletion-check', {
    ids: ['org-a'],
  });
});

it('no detalhe de B, a exclusão ignora a antiga marca de A', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: [] });
  const user = await selectClients(['Empresa A']);
  await user.click(screen.getByText('Empresa B'));
  await user.click(await screen.findByTestId('ez-toolbar-delete-button'));
  await screen.findByRole('dialog');
  expect(api.post).toHaveBeenCalledWith('/organizations/deletion-check', {
    ids: ['org-b'],
  });
});

it('ao abrir B pelo nome, a posição no detalhe permite voltar para A', async () => {
  const user = await selectClients(['Empresa A']);
  await user.click(screen.getByText('Empresa B'));
  expect(screen.getByTestId('ez-toolbar-previous-button')).toBeEnabled();
});
