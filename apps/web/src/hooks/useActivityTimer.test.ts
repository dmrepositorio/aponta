import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '../stores/authStore';
import { api } from '../lib/api';
import { useActivityTimer } from './useActivityTimer';
import type { PreAppointment } from './usePreAppointments';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

let store: PreAppointment[] = [];

function sharedTimer(authorId: string): PreAppointment {
  return {
    id: 'pre-' + authorId,
    beginning: '2026-10-14T22:36:00.000Z',
    ending: null,
    initTime: '19:36',
    endTime: null,
    ticketId: 'ticket-1',
    authorId,
    createdAt: '2026-10-14T22:36:00.000Z',
  };
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useActivityTimer', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { sub: 'u-1', email: 'agent@example.test' },
    });
    store = [];
    vi.clearAllMocks();
    vi.mocked(api.get).mockImplementation((url) =>
      Promise.resolve({
        data: String(url).includes('worklog-contracts')
          ? [{ id: 'contract-1' }]
          : [...store],
      }),
    );
    vi.mocked(api.post).mockImplementation((url: string, body?: unknown) => {
      const control = String(url).match(
        /\/pre-appointments\/([^/]+)\/(pause|resume)$/,
      );
      if (control) {
        store = store.map((row) =>
          row.id === control[1]
            ? {
                ...row,
                pausedAt:
                  control[2] === 'pause' ? new Date().toISOString() : null,
              }
            : row,
        );
        return Promise.resolve({
          data: store.find((row) => row.id === control[1]),
        });
      }
      const input = (body || {}) as { beginning?: string; initTime?: string };
      const created: PreAppointment = {
        id: `pre-${store.length + 1}`,
        beginning: input.beginning || new Date().toISOString(),
        ending: null,
        initTime: input.initTime || '00:00',
        endTime: null,
        ticketId: 'ticket-1',
        authorId: 'u-1',
        createdAt: new Date().toISOString(),
      };
      store = [created, ...store];
      return Promise.resolve({ data: created });
    });
    vi.mocked(api.patch).mockImplementation((url: string, body?: unknown) => {
      const id = String(url).split('/').pop();
      const input = (body || {}) as { ending?: string; endTime?: string };
      store = store.map((row) =>
        row.id === id
          ? {
              ...row,
              ending: input.ending || new Date().toISOString(),
              endTime: input.endTime || '00:00',
            }
          : row,
      );
      return Promise.resolve({ data: store.find((row) => row.id === id) });
    });
    vi.mocked(api.delete).mockImplementation((url: string) => {
      const id = String(url).split('/').pop();
      store = store.filter((row) => row.id !== id);
      return Promise.resolve({ data: { id } });
    });
  });

  afterEach(() => {
    act(() => useAuthStore.setState({ user: null }));
    vi.useRealTimers();
  });

  it('mantém a lista compartilhada sem controlar o cronômetro de outro consultor', async () => {
    store = [sharedTimer('u-2')];
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.timerActive).toBe(false);
    expect(result.current.timerStartISO).toBeNull();
    await act(async () => {
      await result.current.handlePauseTimer();
      await result.current.handleResumeTimer();
      await result.current.handleStopTimer();
      await result.current.handleCancelTimer();
    });
    expect(api.post).not.toHaveBeenCalled();
    expect(api.patch).not.toHaveBeenCalled();
    expect(api.delete).not.toHaveBeenCalled();
    await act(() => result.current.handleStartTimer());
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(result.current.running?.authorId).toBe('u-1');
  });

  it('após recarregar controla apenas o próprio pré mesmo quando o colega aparece primeiro', async () => {
    const colleague = sharedTimer('u-2');
    store = [colleague, sharedTimer('u-1')];
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(result.current.running?.id).toBe('pre-u-1');
    await act(() => result.current.handlePauseTimer());
    await waitFor(() => expect(result.current.timerPaused).toBe(true));
    expect(api.post).toHaveBeenCalledWith(
      '/tickets/ticket-1/pre-appointments/pre-u-1/pause',
    );
    await act(() => result.current.handleResumeTimer());
    await waitFor(() => expect(result.current.timerPaused).toBe(false));
    expect(api.post).toHaveBeenCalledWith(
      '/tickets/ticket-1/pre-appointments/pre-u-1/resume',
    );
    await act(() => result.current.handleStopTimer());
    await waitFor(() => expect(result.current.timerActive).toBe(false));
    expect(result.current.items[0]).toEqual(colleague);
    expect(result.current.items[1].ending).not.toBeNull();
  });

  it('remover um pré encerrado pela lista preserva o tempo do próprio cronômetro pausado', async () => {
    store = [
      { ...sharedTimer('u-1'), pausedAt: '2026-10-14T22:38:00.000Z' },
      {
        ...sharedTimer('u-1'),
        id: 'previous',
        ending: '2026-10-14T22:37:00.000Z',
      },
    ];
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.timerSeconds).toBe(120));
    await act(() => result.current.handleCancelTimer('previous'));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.timerSeconds).toBe(120);
  });

  it('starts a running pré-apontamento persisted on the server', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-14T22:36:00.000Z'));
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleStartTimer();
    });

    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.timerActive).toBe(true);
    expect(result.current.timerStartISO).toBe('2026-10-14T22:36:00.000Z');
    expect(api.post).toHaveBeenCalledWith(
      '/tickets/ticket-1/pre-appointments',
      {
        contractId: 'contract-1',
        beginning: '2026-10-14T22:36:00.000Z',
        initTime: '19:36',
      },
    );
  });
  it('blocks a new timer when commercial eligibility is missing', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: [] });
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });
    await expect(result.current.handleStartTimer()).rejects.toThrow(
      'Cronômetro bloqueado',
    );
    expect(api.post).not.toHaveBeenCalled();
  });
  it('requires explicit selection when multiple contracts cover the timer', async () => {
    vi.mocked(api.get).mockImplementation((url) =>
      Promise.resolve({
        data: String(url).includes('worklog-contracts')
          ? [{ id: 'first' }, { id: 'chosen' }]
          : [],
      }),
    );
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });
    await expect(result.current.handleStartTimer()).rejects.toThrow(
      'Selecione o contrato',
    );
    await act(async () => {
      await result.current.handleStartTimer('chosen');
    });
    expect(api.post).toHaveBeenCalledWith(
      '/tickets/ticket-1/pre-appointments',
      expect.objectContaining({ contractId: 'chosen' }),
    );
  });

  it('stop fills end time without removing the pré-apontamento', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-14T22:36:00.000Z'));
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleStartTimer();
    });
    await waitFor(() => expect(result.current.running).toBeTruthy());

    vi.setSystemTime(new Date('2026-10-14T22:51:00.000Z'));
    await act(async () => {
      await result.current.handleStopTimer();
    });

    await waitFor(() => expect(result.current.timerActive).toBe(false));
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].endTime).toBe('19:51');
  });

  it('starting again appends a second pré-apontamento', async () => {
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleStartTimer();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    await act(async () => {
      await result.current.handleStopTimer();
    });
    await waitFor(() => expect(result.current.timerActive).toBe(false));

    await act(async () => {
      await result.current.handleStartTimer();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(2));
  });

  it('pause and resume are saved on the server and freeze the clock without dropping the pré (DMTE-462 T4)', async () => {
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleStartTimer();
    });
    await waitFor(() => expect(result.current.timerActive).toBe(true));

    act(() => {
      result.current.handlePauseTimer();
    });
    await waitFor(() => expect(result.current.timerPaused).toBe(true));
    expect(api.post).toHaveBeenCalledWith(
      '/tickets/ticket-1/pre-appointments/pre-1/pause',
    );

    act(() => {
      result.current.handleResumeTimer();
    });
    await waitFor(() => expect(result.current.timerPaused).toBe(false));
    expect(api.post).toHaveBeenCalledWith(
      '/tickets/ticket-1/pre-appointments/pre-1/resume',
    );
    expect(result.current.items).toHaveLength(1);
  });

  it('stop and cancel are no-ops when nothing is running', async () => {
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleStopTimer();
      await result.current.handleCancelTimer();
    });

    expect(api.patch).not.toHaveBeenCalled();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('cancel without an id deletes the running pré-apontamento', async () => {
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleStartTimer();
    });
    await waitFor(() => expect(result.current.running).toBeTruthy());

    await act(async () => {
      await result.current.handleCancelTimer();
    });

    await waitFor(() => expect(result.current.items).toHaveLength(0));
  });

  it('cancel removes only the targeted pré-apontamento', async () => {
    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await act(async () => {
      await result.current.handleStartTimer();
    });
    await waitFor(() => expect(result.current.running).toBeTruthy());

    const id = result.current.running!.id;
    await act(async () => {
      await result.current.handleCancelTimer(id);
    });

    await waitFor(() => expect(result.current.items).toHaveLength(0));
  });

  it('treats a running row without beginning as inactive elapsed time', async () => {
    store = [
      {
        id: 'pre-open',
        beginning: '',
        ending: null,
        initTime: '',
        endTime: null,
        ticketId: 'ticket-1',
        authorId: 'u-1',
        createdAt: '2026-10-14T22:36:00.000Z',
      },
    ];

    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await waitFor(() => expect(result.current.timerActive).toBe(true));
    expect(result.current.timerStartISO).toBe('');
    expect(result.current.timerSeconds).toBe(0);
  });

  it('clamps elapsed seconds at zero when the start is in the future', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-14T22:36:00.000Z'));
    store = [
      {
        id: 'pre-future',
        beginning: '2026-10-14T22:40:00.000Z',
        ending: null,
        initTime: '19:40',
        endTime: null,
        ticketId: 'ticket-1',
        authorId: 'u-1',
        createdAt: '2026-10-14T22:36:00.000Z',
      },
    ];

    const { result } = renderHook(() => useActivityTimer('ticket-1'), {
      wrapper,
    });

    await waitFor(() => expect(result.current.timerActive).toBe(true));
    expect(result.current.timerSeconds).toBe(0);
  });
});
