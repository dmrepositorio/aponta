import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TicketWorklogFormSchedule } from './TicketWorklogFormSchedule';

function Schedule({ locked = false }: { locked?: boolean }) {
  const [start, setStart] = useState('13:00');
  const [end, setEnd] = useState('14:00');
  return (
    <TicketWorklogFormSchedule
      day="2026-12-29"
      setDay={vi.fn()}
      lockedToTimer={locked}
      startTimeOfDay={start}
      setStartTimeOfDay={setStart}
      endTimeOfDay={end}
      setEndTimeOfDay={setEnd}
      attendanceType="REMOTE"
      setAttendanceType={vi.fn()}
      computedMinutes={60}
      handleSetDuration={vi.fn()}
      handleExtendEnd={vi.fn()}
    />
  );
}

it('oferece horários em 24h por clique e teclado sem abrir o seletor nativo', async () => {
  const user = userEvent.setup();
  render(<Schedule />);
  const start = screen.getByLabelText('Horário de início');
  expect(start).toHaveAttribute('type', 'text');
  await user.click(
    screen.getByRole('button', { name: 'Escolher horário de início' }),
  );
  await user.click(screen.getByRole('option', { name: '13:15' }));
  expect(start).toHaveValue('13:15');
  expect(start).toHaveFocus();
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(start).toHaveValue('13:30');
  await user.keyboard('{ArrowUp}{Escape}');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(start).toHaveValue('13:30');
});

it('aceita minutos livres, completa os dois-pontos e impede horários inválidos', async () => {
  const user = userEvent.setup();
  render(<Schedule />);
  const end = screen.getByLabelText('Horário de término');
  await user.clear(end);
  await user.type(end, '1457');
  expect(end).toHaveValue('14:57');
  expect(end).toBeValid();
  await user.clear(end);
  await user.type(end, '24:00');
  expect(end).toBeInvalid();
  await user.clear(end);
  await user.type(end, '23:59');
  expect(end).toHaveValue('23:59');
  expect(end).toBeValid();
});

it('mantém os horários do cronômetro bloqueados inclusive pelo teclado', async () => {
  const user = userEvent.setup();
  render(<Schedule locked />);
  const start = screen.getByLabelText('Horário de início');
  expect(start).toHaveAttribute('readonly');
  await user.click(start);
  await user.keyboard('{ArrowDown}{Enter}');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /Escolher horário/ }),
  ).not.toBeInTheDocument();
  expect(start).toHaveValue('13:00');
});
