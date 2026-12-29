import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Worklog } from '../../hooks/useWorklogs';
import { TicketWorklogsHistoryToolbar } from './TicketWorklogsHistoryToolbar';
import { TicketWorklogsPreAppointments } from './TicketWorklogsPreAppointments';

import { summarizeWorklogs } from './ticketWorklogsSummary';

const record: Worklog = {
  id: 'wl1',
  author: { id: 'a', name: 'Ana', email: 'ana@example.test' },
  authorId: 'a',
  ticketId: 't',
  startTime: '2026-12-01T13:00:00Z',
  endTime: '2026-12-01T14:00:00Z',
  createdAt: '2026-12-01T14:00:00Z',
  minutes: 60,
  description: 'Atendimento',
  attendanceType: 'REMOTE',
  billable: true,
  valuationType: 'CONTRACT',
  value: null,
};

it('indica os filtros ativos e devolve foco ao fechar com Escape', async () => {
  const user = userEvent.setup();
  render(
    <TicketWorklogsHistoryToolbar
      dayOptions={['12/10/2026']}
      selectedDay=""
      setSelectedDay={vi.fn()}
      worklogs={[record]}
      filterAuthorId="a"
      filterAttendance="REMOTE"
      authorOptions={[['a', 'Ana']]}
      setFilterAuthorId={vi.fn()}
      setFilterAttendance={vi.fn()}
      toggleExpandAll={vi.fn()}
      allRowsExpanded={false}
    />,
  );
  const trigger = screen.getByTestId('worklog-filter-funnel-btn');
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(trigger).toHaveTextContent('2');
  await user.click(trigger);
  expect(trigger).toHaveAttribute(
    'aria-controls',
    screen.getByTestId('worklog-filter-popover').id,
  );
  await user.click(screen.getByRole('combobox', { name: 'Atendente' }));
  await user.keyboard('{Escape}');
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

it('identifica horário e atendente ao converter ou remover um pré-apontamento', () => {
  const item = {
    ...record,
    beginning: record.startTime,
    ending: record.endTime,
    initTime: '10:00',
    endTime: '11:00',
  };
  render(
    <TicketWorklogsPreAppointments
      preAppointments={[item]}
      pagedPreAppointments={[item]}
      prePage={1}
      preTotalPages={1}
      setPrePage={vi.fn()}
      running={null}
      timerPaused={false}
      handleResumeTimer={vi.fn()}
      handlePauseTimer={vi.fn()}
      handleOpenFromPre={vi.fn()}
      handleCancelTimer={vi.fn()}
      user={null}
    />,
  );
  expect(screen.getByTestId('worklog-pre-convert-btn')).toHaveAccessibleName(
    /Abrir apontamento.*Ana.*10:00/,
  );
  expect(screen.getByTestId('worklog-pre-delete-btn')).toHaveAccessibleName(
    /Remover pré-apontamento.*Ana.*10:00/,
  );
});

const logs = [
  {
    ...record,
    id: 'b',
    minutes: 120,
    author: { ...record.author, name: 'Bruno' },
    value: 2,
  },
  {
    ...record,
    id: 'z',
    minutes: 9,
    author: { ...record.author, name: 'Zélia' },
    valueCents: 1000,
    attendanceType: 'ON_SITE' as const,
    billable: false,
  },
  { ...record, id: 'a', author: { ...record.author, name: 'Álvaro' } },
];
it.each([
  ['author', 'asc', 'abz'],
  ['duration', 'asc', 'zab'],
  ['duration', 'desc', 'baz'],
  ['attendance', 'asc', 'zba'],
  ['billing', 'desc', 'zba'],
  ['value', 'asc', 'bza'],
  ['value', 'desc', 'zba'],
] as const)(
  'ordena %s %s mantendo totais e valores desconhecidos no fim',
  (sortField, sortDir, expectedOrder) => {
    const result = summarizeWorklogs(logs, {
      sortField,
      sortDir,
      expandedRows: {},
      filterAttendance: '',
      filterAuthorId: '',
    });
    expect(result.visibleWorklogs.map((w) => w.id).join('')).toBe(
      expectedOrder,
    );
    expect(result.visibleTotalMinutes).toBe(189);
    expect(result.visibleTotalValue).toBeNull();
    expect(logs.map((w) => w.id).join('')).toBe('bza');
  },
);
