import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { VaultAuditPage } from './VaultAuditPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn() } }));
const agents = [
  { id: 'a', name: 'José Reis' },
  { id: 'b', name: 'Ana Costa' },
];
const calls = () =>
  vi.mocked(api.get).mock.calls.filter(([path]) => path === '/vault/audit');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockImplementation(async (path: string) =>
    path === '/users/agents'
      ? { data: agents }
      : {
          data: {
            data: [
              {
                id: '1',
                createdAt: '2026-01-05T12:00:00Z',
                actorName: 'José Reis',
                action: 'COPY_PASSWORD',
                targetName: 'Portal',
                ipAddress: '2001:db8::1',
              },
            ],
            meta: { total: 1, totalPages: 1, page: 1, limit: 20 },
          },
        },
  );
});
function showAudit() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <VaultAuditPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

it('recusa datas invertidas, preserva a consulta anterior e aceita a correção', async () => {
  const user = showAudit();
  const submit = screen.getByRole('button', { name: 'Exibir' });
  await user.click(submit);
  await screen.findByText('Portal');
  const end = screen.getByLabelText('Data (até)');
  fireEvent.change(screen.getByLabelText('Data (de)'), {
    target: { value: '2026-01-08' },
  });
  fireEvent.change(end, { target: { value: '2026-01-05' } });
  await user.click(submit);
  expect(end).toHaveAttribute('aria-invalid', 'true');
  expect(end).toHaveFocus();
  expect(screen.getByText(/data final/i)).toBeVisible();
  expect(calls()).toHaveLength(1);
  expect(screen.getByText(/Filtros aplicados: nenhum/)).toBeVisible();
  fireEvent.change(end, { target: { value: '2026-01-08' } });
  await user.click(submit);
  await waitFor(() => expect(calls()).toHaveLength(2));
  expect(end).not.toHaveAttribute('aria-invalid', 'true');
});

it('busca o atendente sem acentos e filtra pelo identificador escolhido', async () => {
  const user = showAudit();
  const agent = screen.getByRole('combobox', { name: 'Atendente' });
  await user.type(agent, 'jose');
  expect(screen.queryByRole('option', { name: 'Ana Costa' })).toBeNull();
  await user.click(await screen.findByRole('option', { name: 'José Reis' }));
  expect(calls()).toHaveLength(0);
  await user.click(screen.getByRole('button', { name: 'Exibir' }));
  await screen.findByText('Portal');
  expect(calls()[0][1]).toMatchObject({ params: { actorId: 'a' } });
});

it('oferece nova tentativa para a lista de atendentes sem consultar eventos', async () => {
  vi.mocked(api.get).mockRejectedValueOnce(new Error('temporário'));
  const user = showAudit();
  await user.click(
    await screen.findByRole('button', { name: 'Recarregar atendentes' }),
  );
  await user.click(screen.getByRole('combobox', { name: 'Atendente' }));
  expect(
    await screen.findByRole('option', { name: 'Ana Costa' }),
  ).toBeVisible();
  expect(calls()).toHaveLength(0);
});

it('associa os cinco cabeçalhos aos dados e conserva o IPv6', async () => {
  const user = showAudit();
  await user.click(screen.getByRole('button', { name: 'Exibir' }));
  await screen.findByText('2001:db8::1');
  const headers = screen.getAllByRole('columnheader');
  expect(headers).toHaveLength(5);
  headers.forEach((header) => expect(header).toHaveAttribute('scope', 'col'));
});
