import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { TicketDetailPage } from './TicketDetailPage';

vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const path = '/tickets/t-1/technical-estimate';
const pending = {
  minutes: null,
  consumedMinutes: 0,
  pendingMinutes: 0,
  canCreate: true,
  canRevise: false,
  startedAt: null,
  resolveDeadline: null,
  history: [],
};
const previous = {
  minutes: 120,
  previousMinutes: null,
  reason: null,
  authorName: 'Responsável',
  createdAt: '2026-12-28T13:00:00Z',
  previousDeadline: null,
  resolveDeadline: null,
};
const saved = {
  ...pending,
  minutes: 120,
  canCreate: false,
  history: [previous],
};
const ticket = {
  id: 't-1',
  protocol: 'AP-001',
  title: 'Teste de estimativa',
  description: 'Teste',
  status: 'IN_PROGRESS',
  priority: 'HIGH',
  requesterId: 'requester',
  agentId: 'tech',
  serviceDeskId: 'sd-1',
  responseDeadline: '2026-12-28T15:00:00Z',
  resolveDeadline: '2026-12-28T17:00:00Z',
  createdAt: '2026-12-28T12:00:00Z',
  updatedAt: '2026-12-28T12:00:00Z',
};

function show(
  estimate: object,
  role: 'AGENT' | 'AGENT_MASTER' | 'ADMIN' | 'CLIENT' = 'AGENT',
  enabled = true,
  currentTicket = ticket,
) {
  useAuthStore.setState({
    token: 'fixture',
    user: { sub: 'tech', role, email: 'tech@example.test' },
  });
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url === '/auth/me')
      return { data: { permissions: ['CREATE_EDIT_WORKLOGS'] } };
    if (url === '/feature-flags')
      return { data: { 'technical-estimates': enabled } };
    if (url === '/tickets/t-1') return { data: { ...currentTicket } };
    if (url === path) {
      if (estimate instanceof Error) throw estimate;
      return { data: await estimate };
    }
    if (url.endsWith('/worklog-contracts'))
      return { data: [{ id: 'contract' }] };
    return { data: [] };
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/tickets/t-1']}>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('#1063 estimativa técnica', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });
  it('mantém o clique em iniciar enquanto carrega a previsão inicial', async () => {
    let respond!: (value: typeof pending) => void;
    const user = show(
      new Promise<typeof pending>((resolve) => {
        respond = resolve;
      }),
    );
    await user.click(await screen.findByTestId('ticket-header-play-btn'));
    respond(pending);
    expect(
      await screen.findByRole('dialog', { name: 'Estimativa técnica' }),
    ).toBeVisible();
    expect(api.post).not.toHaveBeenCalled();
  });
  it.each([
    [180, '3h', '37,5%', 'Saldo de 5h'],
    [60, '1h', '12,5%', 'Saldo de 7h'],
    [0, '0 min', '0%', 'Saldo de 8h'],
    [480, '8h', '100%', 'Saldo de 0 min'],
    [540, '9h', '112,5%', 'Excedente de 1h'],
  ] as const)(
    '#1065 usa os %i minutos consolidados pela API mesmo com histórico vazio',
    async (consumedMinutes, consumed, percentage, balance) => {
      const user = show({
        ...saved,
        minutes: 480,
        consumedMinutes,
        resolveDeadline: '2026-12-28T19:00:00Z',
      });
      await user.click(
        await screen.findByRole('tab', { name: 'Apontamentos' }),
      );
      const panel = within(await screen.findByTestId('technical-estimate'));
      expect(panel.getByText(percentage)).toBeVisible();
      expect(
        panel.getByRole('progressbar', { name: 'Consumo da estimativa' }),
      ).toHaveAttribute('aria-valuetext', percentage);
      expect(panel.getByText(balance)).toBeVisible();
      expect(panel.getAllByText(consumed).length).toBeGreaterThan(0);
      expect(panel.getByText('28/12/2026 16:00')).toBeVisible();
      expect(panel.queryByText(/provisório/)).toBeNull();
      expect(screen.queryByText('Horas')).toBeNull();
    },
  );

  it('#1065 identifica a parcela provisória sem somar novamente e explica o cronômetro', async () => {
    const user = show({ ...saved, consumedMinutes: 90, pendingMinutes: 60 });
    await user.click(await screen.findByRole('tab', { name: 'Apontamentos' }));
    const panel = within(await screen.findByTestId('technical-estimate'));
    expect(panel.getByText('75%')).toBeVisible();
    expect(panel.getByText('Saldo de 30 min')).toBeVisible();
    expect(
      panel.getByText(
        'Já inclui 1h de consumo provisório, aguardando liberação.',
      ),
    ).toBeVisible();
    expect(panel.getByText(/cronômetro.*salvar o apontamento/i)).toBeVisible();
    expect(panel.getByText('Sem prazo')).toBeVisible();
  });
  it('#1064 atualiza o prazo de resolução ao iniciar o cronômetro sem mudar o de resposta', async () => {
    const currentTicket = { ...ticket };
    const user = show(saved, 'AGENT', true, currentTicket);
    vi.mocked(api.post).mockImplementation(async () => {
      currentTicket.resolveDeadline = '2026-12-28T19:00:00Z';
      return { data: { id: 'pre-1' } };
    });
    expect(await screen.findByText('28/12/2026 14:00')).toBeVisible();
    await user.click(await screen.findByTestId('ticket-header-play-btn'));
    expect(await screen.findByText('28/12/2026 16:00')).toBeVisible();
    expect(screen.getByText('28/12/2026 12:00')).toBeVisible();
  });
  it('encaminha o início pela aba Geral, exige minutos positivos e não inicia sem nova ação', async () => {
    const estimate = { ...pending };
    const user = show(estimate);
    vi.mocked(api.post).mockImplementation(async () => {
      Object.assign(estimate, saved);
      return { data: saved };
    });
    await user.click(await screen.findByTestId('ticket-header-play-btn'));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Estimativa técnica' }),
    );
    expect(api.post).not.toHaveBeenCalled();
    const confirm = dialog.getByRole('button', { name: 'Salvar estimativa' });
    expect(confirm).toBeDisabled();
    await user.type(dialog.getByLabelText('Horas'), '2');
    await user.type(dialog.getByLabelText('Minutos'), '60');
    expect(confirm).toBeDisabled();
    await user.clear(dialog.getByLabelText('Minutos'));
    await user.click(confirm);
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(path, { minutes: 120 }),
    );
    expect(await screen.findByText('2h')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Revisar estimativa' }),
    ).toBeNull();
    expect(api.post).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('ticket-header-play-btn'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/pre-appointments',
        expect.objectContaining({ contractId: 'contract' }),
      ),
    );
  });
  it('exige a previsão também para iniciar o lançamento manual', async () => {
    const user = show(pending);
    await user.click(await screen.findByRole('tab', { name: 'Apontamentos' }));
    await user.click(screen.getByTestId('open-worklog-modal-btn'));
    expect(
      await screen.findByRole('dialog', { name: 'Estimativa técnica' }),
    ).toBeVisible();
    expect(api.post).not.toHaveBeenCalled();
  });
  it('não permite criar por outro consultor nem administrador sem autorização', async () => {
    const user = show({ ...pending, canCreate: false }, 'ADMIN');
    await user.click(await screen.findByTestId('ticket-header-play-btn'));
    expect(await screen.findByText(/aguardando.*responsável/i)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Informar estimativa' }),
    ).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });
  it('exige justificativa para revisar e mostra o histórico com autor e antes e depois', async () => {
    const estimate = { ...saved, canRevise: true };
    const user = show(estimate, 'AGENT_MASTER');
    const revision = {
      ...previous,
      previousMinutes: 120,
      minutes: 150,
      authorName: 'Gerente',
      reason: 'Mudança de escopo',
    };
    vi.mocked(api.post).mockImplementation(async () => {
      Object.assign(estimate, { minutes: 150, history: [previous, revision] });
      return { data: await estimate };
    });
    await user.click(await screen.findByRole('tab', { name: 'Apontamentos' }));
    await user.click(
      await screen.findByRole('button', { name: 'Revisar estimativa' }),
    );
    const confirm = screen.getByRole('button', { name: 'Salvar revisão' });
    await user.clear(screen.getByLabelText('Minutos'));
    await user.type(screen.getByLabelText('Minutos'), '30');
    expect(confirm).toBeDisabled();
    await user.type(
      screen.getByRole('textbox', { name: 'Justificativa' }),
      ' Mudança de escopo ',
    );
    await user.click(confirm);
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(path + '/revisions', {
        minutes: 150,
        reason: 'Mudança de escopo',
      }),
    );
    await user.click(screen.getByText(/Histórico da estimativa/));
    expect(await screen.findByText('Mudança de escopo')).toBeVisible();
    expect(screen.getByText(/2h → 2h 30m/)).toBeVisible();
    expect(screen.getByText(/Gerente/)).toBeVisible();
  });
  it('não libera o início ou vaza dados se a consulta falhar', async () => {
    const user = show(new Error('Dados de outra empresa'));
    await user.click(await screen.findByTestId('ticket-header-play-btn'));
    expect(
      await screen.findByRole('button', { name: 'Tentar novamente' }),
    ).toBeVisible();
    expect(screen.queryByText('Dados de outra empresa')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });
  it.each([
    ['CLIENT', true],
    ['AGENT', false],
  ] as const)(
    'não consulta a previsão para %s com flag %s',
    async (role, enabled) => {
      show(saved, role, enabled);
      await screen.findByText('Teste de estimativa');
      expect(api.get).not.toHaveBeenCalledWith(path);
      expect(screen.queryByTestId('technical-estimate')).toBeNull();
    },
  );
});
