import { startTechnicalDeadline } from './technical-deadline';

const friday = new Date('2026-12-18T14:00:00-03:00');
const work = { ticketId: 't', authorId: 'a', startTime: friday };
const agenda = {
  id: 'ag',
  userId: 'a',
  ticketId: 't',
  type: 'AGENDA',
  startTime: friday,
  endTime: new Date('2026-12-18T16:00:00-03:00'),
};
function scenario(appointments: unknown[] = [agenda]) {
  const estimate = {
    startedAt: null,
    minutes: 480,
    ticket: { serviceDeskId: 'desk' },
  };
  const db = {
    $queryRaw: jest.fn(),
    technicalEstimate: {
      findUnique: jest.fn().mockResolvedValue(estimate),
      update: jest.fn(),
    },
    appointment: { findMany: jest.fn().mockResolvedValue(appointments) },
    businessHour: {
      findMany: jest.fn().mockResolvedValue(
        [1, 5].flatMap((weekday) => [
          { weekday, startTime: '08:00', endTime: '12:00' },
          { weekday, startTime: '14:00', endTime: '18:00' },
        ]),
      ),
    },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    ticket: { update: jest.fn() },
  };
  return { db, estimate };
}
describe('Marco técnico #1064', () => {
  it.each([
    {},
    { appointmentId: 'ag' },
    { approvalStatus: 'APPROVED', appointmentId: 'ag' },
  ])('preserva início real e altera apenas solução %j', async (extra) => {
    const { db } = scenario();
    await startTechnicalDeadline(db as never, { ...work, ...extra });
    expect(db.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'a' }),
      }),
    );
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.technicalEstimate.update).toHaveBeenCalledWith({
      where: { ticketId: 't' },
      data: { startedAt: friday },
    });
    expect(db.businessHour.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { serviceDeskId: 'desk' } }),
    );
    expect(db.ticket.update).toHaveBeenCalledWith({
      where: { id: 't' },
      data: { resolveDeadline: new Date('2026-12-21T12:00:00-03:00') },
    });
  });
  it('não reinicia o prazo de um marco já gravado, mesmo com lançamento anterior', async () => {
    const { db, estimate } = scenario();
    db.technicalEstimate.findUnique.mockResolvedValue({
      ...estimate,
      startedAt: agenda.endTime,
    });
    await startTechnicalDeadline(db as never, work);
    expect(db.technicalEstimate.update).not.toHaveBeenCalled();
    expect(db.ticket.update).not.toHaveBeenCalled();
  });
  it.each([
    [],
    [{ ...agenda, ticketId: 'x', ignoresWorklogRule: true }],
    [agenda, { ...agenda, type: 'ABSENCE' }],
  ])(
    'sem agenda própria válida mantém SLA da mesa (%j)',
    async (...appointments) => {
      const { db } = scenario(appointments);
      await startTechnicalDeadline(db as never, work);
      expect(db.technicalEstimate.update).not.toHaveBeenCalled();
      expect(db.ticket.update).not.toHaveBeenCalled();
    },
  );
  it.each([
    { approvalStatus: 'PENDING' },
    { approvalStatus: 'REJECTED' },
    { sourcePreAppointmentId: 'timer' },
    { appointmentId: 'outra' },
  ])('não usa lançamento inválido ou conversão %j', async (extra) => {
    const { db } = scenario();
    await startTechnicalDeadline(db as never, { ...work, ...extra });
    expect(db.technicalEstimate.update).not.toHaveBeenCalled();
    expect(db.ticket.update).not.toHaveBeenCalled();
  });
});
