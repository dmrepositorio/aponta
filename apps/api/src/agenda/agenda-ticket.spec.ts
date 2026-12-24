import { Role } from '@prisma/client';
import { validate } from 'class-validator';
import { AgendaService } from './agenda.service';
import { legacyAgendaAccess } from './agenda-access.testing';
import { QueryAppointmentDto } from './dto/query-appointment.dto';

it('aceita o filtro na lista branca e rejeita um vínculo vazio', async () => {
  const query = Object.assign(new QueryAppointmentDto(), { ticketId: 't1' });
  expect(
    await validate(query, { whitelist: true, forbidNonWhitelisted: true }),
  ).toHaveLength(0);
  query.ticketId = ' ';
  expect(await validate(query)).toHaveLength(1);
});

it('combina o chamado solicitado com a mesa e a agenda do atendente', async () => {
  const findMany = jest.fn();
  const agenda = new AgendaService(
    { appointment: { findMany } } as never,
    {} as never,
    legacyAgendaAccess(),
  );
  await agenda.findAll(
    { ticketId: 't1', type: 'AGENDA' },
    { id: 'u1', role: Role.AGENT },
  );
  expect(findMany.mock.calls[0][0].where).toMatchObject({
    userId: 'u1',
    type: 'AGENDA',
    ticketId: 't1',
    ticket: {
      is: {
        serviceDesk: {
          OR: expect.arrayContaining([{ agents: { some: { id: 'u1' } } }]),
        },
      },
    },
  });
});
