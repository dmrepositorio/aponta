import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AssignTicketDto } from './assign-ticket.dto';

const errorsFor = (body: unknown) =>
  validate(plainToInstance(AssignTicketDto, body));

// O contrato do assign não muda com a ação de desatribuir (#708): o `agentId`
// vazio já era recusado, e quem quer tirar o atendente chama PATCH :id/unassign.
describe('AssignTicketDto (#708)', () => {
  it('aceita um UUID', async () => {
    expect(
      await errorsFor({ agentId: '6f1c2b8e-3a4d-4e5f-9a7b-1c2d3e4f5a6b' }),
    ).toHaveLength(0);
  });

  it.each([
    ['vazio', { agentId: '' }],
    ['ausente', {}],
    ['nulo', { agentId: null }],
    ['texto que não é UUID', { agentId: 'agent-1' }],
  ])('recusa agentId %s', async (_label, body) => {
    expect((await errorsFor(body)).length).toBeGreaterThan(0);
  });
});
