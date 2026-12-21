import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import { AppointmentModal } from './AppointmentModal';
import { Appointment } from '../../hooks/useAppointments';

vi.mock('../../lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) =>
      url === '/organizations' || url === '/service-desks'
        ? Promise.resolve({ data: [] })
        : Promise.resolve({
            data: {
              data: [],
              meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
            },
          }),
    ),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

// #907: a CI roda em UTC, onde "09:00Z" e "09:00 local" coincidem e o erro some.
// Fixar o fuso do navegador do usuário (UTC-3) faz o teste reprovar no código antigo.
const originalTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'America/Sao_Paulo';
});
afterAll(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

const renderModal = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {ui}
    </QueryClientProvider>,
  );

const existing = (startTime: string, endTime: string) =>
  ({
    id: 'app-1',
    title: 'Reunião',
    startTime,
    endTime,
    type: 'AGENDA',
    userId: 'user-1',
    createdAt: startTime,
    updatedAt: startTime,
  }) as Appointment;

describe('AppointmentModal: fuso horário (#907)', () => {
  it('o fuso do teste é UTC-3', () => {
    expect(new Date('2026-12-19T12:00:00Z').getHours()).toBe(9);
  });

  it('09h-11h digitados são enviados como 09h-11h locais, não como UTC', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    renderModal(
      <AppointmentModal
        isOpen
        onClose={vi.fn()}
        onSave={onSave}
        initialDate="2026-12-19"
      />,
    );
    fireEvent.change(
      screen.getByPlaceholderText(
        'Ex: Reunião com cliente, Atendimento remoto...',
      ),
      { target: { value: 'Visita' } },
    );
    fireEvent.change(screen.getByDisplayValue('10:00'), {
      target: { value: '11:00' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Salvar$/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const payload = onSave.mock.calls[0][0];
    expect(payload.startTime).toBe('2026-12-19T12:00:00.000Z');
    expect(payload.endTime).toBe('2026-12-19T14:00:00.000Z');
  });

  it('ao reabrir, mostra o mesmo intervalo 09h-11h que foi informado', () => {
    renderModal(
      <AppointmentModal
        isOpen
        onClose={vi.fn()}
        onSave={vi.fn()}
        appointment={existing(
          '2026-12-19T12:00:00.000Z',
          '2026-12-19T14:00:00.000Z',
        )}
      />,
    );
    expect(screen.getByDisplayValue('09:00')).toBeInTheDocument();
    expect(screen.getByDisplayValue('11:00')).toBeInTheDocument();
  });

  it('ao reabrir um compromisso noturno, o dia é o local e não o do UTC', () => {
    // 22h30 do dia 19 em Brasília já é dia 20 em UTC.
    renderModal(
      <AppointmentModal
        isOpen
        onClose={vi.fn()}
        onSave={vi.fn()}
        appointment={existing(
          '2026-12-20T01:30:00.000Z',
          '2026-12-20T02:30:00.000Z',
        )}
      />,
    );
    expect(screen.getAllByDisplayValue('2026-12-19')).toHaveLength(2);
  });
});
