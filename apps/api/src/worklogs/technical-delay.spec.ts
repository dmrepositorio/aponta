import { needsLateRelease } from './technical-delay';

const endTime = new Date('2026-12-18T16:00:00-03:00');
function scenario() {
  const appointment = { id: 'a', endTime };
  const technicalEstimate = {
    startedAt: null as Date | null,
    ticket: {
      serviceDesk: {
        businessHours: [1, 5].flatMap((weekday) => [
          { weekday, startTime: '08:00', endTime: '12:00' },
          { weekday, startTime: '14:00', endTime: '18:00' },
        ]),
        holidays: [] as { date: Date }[],
      },
    },
  };
  const db = {
    $queryRaw: jest.fn(),
    appointment: { findFirst: jest.fn().mockResolvedValue(appointment) },
    technicalEstimate: {
      findUnique: jest.fn().mockResolvedValue(technicalEstimate),
    },
  };
  const late = (time = '16:00') =>
    needsLateRelease(
      db as never,
      't',
      'u',
      new Date('2026-12-21T' + time + ':00-03:00'),
    );
  return { db, technicalEstimate, late };
}
describe('Liberação após a agenda #1066', () => {
  it('às 7h59 libera normalmente e às 8h úteis exige decisão sem depender de aviso', async () => {
    const { late, db } = scenario();
    expect(await late('15:59')).toBe(false);
    expect(await late()).toBe(true);
    expect(db.appointment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ticketId: 't', userId: 'u', type: 'AGENDA' },
        orderBy: [{ startTime: 'desc' }, { id: 'desc' }],
      }),
    );
  });
  it('não exige por atraso após início, sem agenda, feriado ou reagendamento', async () => {
    const { db, technicalEstimate, late } = scenario();
    db.appointment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        endTime: new Date('2026-12-21T18:00:00-03:00'),
      });
    expect(await late()).toBe(false);
    expect(await late()).toBe(false);
    technicalEstimate.ticket.serviceDesk.holidays.push({
      date: new Date('2026-12-21'),
    });
    expect(await late()).toBe(false);
    technicalEstimate.ticket.serviceDesk.holidays = [];
    technicalEstimate.startedAt = endTime;
    expect(await late()).toBe(false);
  });
});
