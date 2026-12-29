import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TicketWorklogFormSchedule } from './TicketWorklogFormSchedule';

function Schedule({ locked = false }: { locked?: boolean }) {
  const [day, setDay] = useState('2026-12-29');
  const [start, setStart] = useState('13:00');
  const [end, setEnd] = useState('14:00');
  return (
    <>
      <TicketWorklogFormSchedule
        day={day}
        setDay={setDay}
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
      <output data-testid="form-day">{day}</output>
    </>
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

it('exibe a data em português e preserva o dia ISO no formulário', async () => {
  const user = userEvent.setup();
  render(<Schedule />);
  const day = screen.getByTestId('worklog-day-input');
  expect(day).toHaveValue('29/12/2026');
  expect(day).toHaveAttribute('type', 'text');
  await user.clear(day);
  await user.type(day, '29022024');
  expect(day).toHaveValue('29/02/2024');
  expect(day).toBeValid();
  expect(screen.getByTestId('form-day')).toHaveTextContent('2024-02-29');
  await user.clear(day);
  await user.type(day, '29/02/2025');
  expect(day).toBeInvalid();
  expect(screen.getByTestId('form-day')).toBeEmptyDOMElement();
  fireEvent.change(day, { target: { value: '2026-10-14' } });
  expect(day).toHaveValue('14/10/2026');
  expect(screen.getByTestId('form-day')).toHaveTextContent('2026-10-14');
});

it('permite escolher a data no calendário sem gravar a navegação entre meses', async () => {
  const user = userEvent.setup();
  render(<Schedule />);
  const day = screen.getByTestId('worklog-day-input');
  const button = screen.getByRole('button', { name: 'Escolher dia' });
  await user.click(button);
  expect(screen.getByText('Dezembro 2026')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Próximo mês' }));
  expect(day).toHaveValue('29/12/2026');
  await user.click(screen.getByRole('button', { name: '3' }));
  expect(day).toHaveValue('03/01/2027');
  expect(screen.getByTestId('form-day')).toHaveTextContent('2027-01-03');
  expect(day).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(screen.getByText('Janeiro 2027')).toBeVisible();
  await user.keyboard('{Escape}');
  expect(screen.queryByText('Janeiro 2027')).not.toBeInTheDocument();
  expect(day).toHaveFocus();
});

it('mostra o dia em português sem permitir alterar o cronômetro', async () => {
  render(<Schedule locked />);
  const day = screen.getByTestId('worklog-day-input');
  expect(day).toHaveAttribute('readonly');
  expect(day).toHaveValue('29/12/2026');
  expect(
    screen.queryByRole('button', { name: 'Escolher dia' }),
  ).not.toBeInTheDocument();
});
