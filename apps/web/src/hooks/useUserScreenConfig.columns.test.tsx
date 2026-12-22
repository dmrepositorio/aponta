import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useUserScreenConfig } from './useUserScreenConfig';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));

const screen = 'tickets-list';
const url = '/me/screen-preferences/tickets-list';
const defaults = {
  grid: {
    density: 'compact' as const,
    columnVisibility: { title: true },
    columnOrder: ['title', 'status'],
    columnSizing: { title: 180 },
  },
};

describe('preferências das colunas', () => {
  afterEach(() => vi.clearAllMocks());

  it('carrega larguras e restaura só as colunas, preservando as outras escolhas', async () => {
    const otherPreferences = {
      groupBy: 'status',
      savedFilters: [{ id: '1', name: 'Abertos', criteria: { open: true } }],
      collapsed: { pending: true },
      form: { layout: 'SIDE_BY_SIDE' },
      viewMode: 'FORM',
    };
    vi.mocked(api.get).mockResolvedValue({
      data: {
        ...otherPreferences,
        grid: {
          density: 'comfortable',
          columnSizing: { title: 300 },
          columnOrder: ['status', 'title'],
          columnVisibility: { title: false },
        },
      },
    });
    const { result, unmount } = renderHook(() =>
      useUserScreenConfig(screen, defaults),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.config.grid.columnSizing).toEqual({ title: 300 });
    act(() => result.current.resetColumns());
    const expected = {
      ...otherPreferences,
      grid: { ...defaults.grid, density: 'comfortable' },
    };
    expect(result.current.config).toEqual(expected);
    unmount();
    expect(api.put).toHaveBeenCalledWith(url, expected);
  });

  it('aceita configuração antiga e persiste larguras sem alterar a ordem', async () => {
    const columnOrder = ['status', 'title'];
    vi.mocked(api.get).mockResolvedValue({ data: { grid: { columnOrder } } });
    const { result, unmount } = renderHook(() => useUserScreenConfig(screen));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.config.grid.columnOrder).toEqual(columnOrder);
    expect(result.current).toHaveProperty('setColumnSizing');
    const columnSizing = { title: 222.5, status: 48 };
    act(() => result.current.setColumnSizing(columnSizing));
    expect(result.current.config.grid).toMatchObject({
      columnOrder,
      columnSizing,
    });
    unmount();
    expect(api.put).toHaveBeenCalledWith(url, result.current.config);
  });

  it('ignora larguras inválidas na leitura e na gravação', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: { grid: { columnSizing: { title: 0 } } },
    });
    const { result, unmount } = renderHook(() =>
      useUserScreenConfig(screen, defaults),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.config.grid).toEqual(defaults.grid);
    act(() => result.current.setColumnSizing({ title: Infinity }));
    expect(result.current.config.grid).toEqual(defaults.grid);
    unmount();
    expect(api.put).not.toHaveBeenCalled();
  });
});
