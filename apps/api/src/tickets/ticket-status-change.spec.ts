import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  cancelTicket,
  changeTicketStage,
  changeTicketStatus,
} from './ticket-status-change';

const admin = ticketOperationAdmin;
const deskBase = {
  listedGroupsOnly: false,
  agents: [],
  agentGroups: [],
  allowCancelTicket: true,
  defaultClosedStatus: null,
  evaluationEnabled: false,
};

function setup(
  existing: unknown,
  desk: unknown,
  extra: Record<string, Record<string, jest.Mock>> = {},
) {
  const result = fakeTicketOperationContext({
    ticket: {
      findUnique: jest.fn().mockResolvedValue(existing),
      update: jest.fn().mockImplementation(async (args) => ({
        ...args.data,
        requester: { email: 'cliente@x.test' },
      })),
    },
    serviceDesk: { findUnique: jest.fn().mockResolvedValue(desk) },
    ...extra,
  });
  // GH-710: findOne é o ponto de entrada; reflete o existing.
  if (existing) result.findOne.mockResolvedValue(existing);
  return result;
}

describe('changeTicketStage (#605)', () => {
  const stages = (target: unknown, transition: unknown = { id: 'tr' }) => ({
    ticketStage: { findFirst: jest.fn().mockResolvedValue(target) },
    ticketStageTransition: {
      findUnique: jest.fn().mockResolvedValue(transition),
    },
  });

  it('chamado inexistente: 404', async () => {
    // GH-710: 404 agora vem de findOne, não de findUnique.
    const { ctx, findOne } = setup(null, null);
    findOne.mockRejectedValue(new NotFoundException('not found'));
    await expect(
      changeTicketStage(ctx, 't1', 's2', admin),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('estágio de outra mesa: 400', async () => {
    const { ctx } = setup(
      { id: 't1', serviceDeskId: 'd1', stageId: 's1' },
      deskBase,
      stages(null),
    );
    await expect(changeTicketStage(ctx, 't1', 's2', admin)).rejects.toThrow(
      'Estágio não pertence à mesa do ticket',
    );
  });

  it('transição fora do grafo da mesa: 400', async () => {
    const { ctx } = setup(
      { id: 't1', serviceDeskId: 'd1', stageId: 's1' },
      deskBase,
      stages({ id: 's2', isInitial: false, isFinal: false }, null),
    );
    await expect(changeTicketStage(ctx, 't1', 's2', admin)).rejects.toThrow(
      'Transição de estágio não permitida',
    );
  });

  it('chamado sem estágio só vai para o inicial', async () => {
    const { ctx } = setup(
      { id: 't1', serviceDeskId: 'd1', stageId: null },
      deskBase,
      stages({ id: 's2', isInitial: false, isFinal: false }),
    );
    await expect(changeTicketStage(ctx, 't1', 's2', admin)).rejects.toThrow(
      'Ticket sem estágio só pode ir para o inicial',
    );
  });

  it('chamado sem estágio vai para o inicial sem consultar transição', async () => {
    const { ctx, prisma } = setup(
      { id: 't1', serviceDeskId: 'd1', stageId: null },
      deskBase,
      stages({ id: 's1', isInitial: true, isFinal: false }),
    );
    await changeTicketStage(ctx, 't1', 's1', admin);
    expect(prisma.ticketStageTransition.findUnique).not.toHaveBeenCalled();
    expect(prisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { stage: { connect: { id: 's1' } } },
    });
  });

  it('estágio final sem mesa no banco fecha como CLOSED e audita', async () => {
    const { ctx, prisma } = setup(
      { id: 't1', serviceDeskId: 'd1', stageId: 's1' },
      null,
      stages({ id: 's9', isInitial: false, isFinal: true }),
    );
    await changeTicketStage(ctx, 't1', 's9', admin);
    expect(prisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { stage: { connect: { id: 's9' } }, status: TicketStatus.CLOSED },
    });
    expect(prisma.ticketAudit.create).toHaveBeenCalledWith({
      data: {
        ticketId: 't1',
        userId: 'admin-1',
        action: 'STAGE_CHANGED',
        prevVal: 's1',
        newVal: 's9',
      },
    });
  });

  it('atendente fora da lista de mesa restrita não move o estágio', async () => {
    const agent = { id: 'ag-1', role: Role.AGENT } as CurrentUserPayload;
    const { ctx, prisma } = setup(
      { id: 't1', serviceDeskId: 'd1', stageId: 's1' },
      { ...deskBase, listedGroupsOnly: true },
      stages({ id: 's2', isInitial: false, isFinal: false }),
    );
    await expect(
      changeTicketStage(ctx, 't1', 's2', agent),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });
});

describe('changeTicketStatus (#605)', () => {
  it('chamado inexistente: 404', async () => {
    // GH-710: 404 agora vem de findOne, não de findUnique.
    const { ctx, findOne } = setup(null, null);
    findOne.mockRejectedValue(new NotFoundException('not found'));
    await expect(
      changeTicketStatus(ctx, 't1', TicketStatus.IN_PROGRESS, admin),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('sair da pausa sem marca de início não soma tempo de pausa', async () => {
    const { ctx, prisma } = setup(
      {
        id: 't1',
        serviceDeskId: 'd1',
        status: TicketStatus.ON_HOLD,
        slaPausedAt: null,
        slaAccumulatedPauseTime: 7,
      },
      { ...deskBase, allowPauseResumeSla: true },
    );
    await changeTicketStatus(ctx, 't1', TicketStatus.IN_PROGRESS, admin);
    const { data } = prisma.ticket.update.mock.calls[0][0];
    expect(data).toEqual({ status: TicketStatus.IN_PROGRESS });
  });

  it('resolver numa mesa com avaliação gera o token de CSAT uma vez', async () => {
    const { ctx, prisma } = setup(
      {
        id: 't1',
        serviceDeskId: 'd1',
        status: TicketStatus.IN_PROGRESS,
        csatToken: null,
      },
      { ...deskBase, evaluationEnabled: true },
    );
    await changeTicketStatus(ctx, 't1', TicketStatus.RESOLVED, admin);
    const { data } = prisma.ticket.update.mock.calls[0][0];
    expect(data.csatToken).toEqual(expect.any(String));
    expect(data.closedAt).toBeInstanceOf(Date);
  });

  it('reabrir com resposta padrão só de espaços não cria comentário', async () => {
    const { ctx, prisma } = setup(
      {
        id: 't1',
        serviceDeskId: 'd1',
        status: TicketStatus.CLOSED,
      },
      {
        ...deskBase,
        allowReopenUnbilled: true,
        reopenDefaultReplyUnbilled: '   ',
      },
      {
        worklog: { findMany: jest.fn().mockResolvedValue([]) },
        comment: { create: jest.fn() },
      },
    );
    await changeTicketStatus(ctx, 't1', TicketStatus.OPEN, admin);
    expect(prisma.comment.create).not.toHaveBeenCalled();
    expect(prisma.ticket.update.mock.calls[0][0].data.closedAt).toBeNull();
  });
});

describe('cancelTicket (#605)', () => {
  it('chamado inexistente: 404', async () => {
    // GH-710: 404 agora vem de findOne, não de findUnique.
    const { ctx, findOne } = setup(null, null);
    findOne.mockRejectedValue(new NotFoundException('not found'));
    await expect(cancelTicket(ctx, 't1', admin)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('chamado já fechado: 400 sem consultar a mesa', async () => {
    const { ctx, prisma } = setup(
      { id: 't1', serviceDeskId: 'd1', status: TicketStatus.CLOSED },
      deskBase,
    );
    await expect(cancelTicket(ctx, 't1', admin)).rejects.toThrow(
      new BadRequestException('Este ticket já está fechado.'),
    );
    expect(prisma.serviceDesk.findUnique).not.toHaveBeenCalled();
  });

  it('mesa inexistente: 400', async () => {
    const { ctx } = setup(
      { id: 't1', serviceDeskId: 'd1', status: TicketStatus.OPEN },
      null,
    );
    await expect(cancelTicket(ctx, 't1', admin)).rejects.toThrow(
      'Invalid serviceDeskId: service desk does not exist',
    );
  });

  it('mesa sem status de fechamento próprio cancela como CLOSED e avisa', async () => {
    const { ctx, prisma, emit } = setup(
      { id: 't1', serviceDeskId: 'd1', status: TicketStatus.OPEN },
      deskBase,
    );
    await cancelTicket(ctx, 't1', admin);
    const { data } = prisma.ticket.update.mock.calls[0][0];
    expect(data.status).toBe(TicketStatus.CLOSED);
    expect(data.closedAt).toBeInstanceOf(Date);
    expect(prisma.ticketAudit.create).toHaveBeenCalledWith({
      data: {
        action: 'cancelled',
        prevVal: TicketStatus.OPEN,
        newVal: TicketStatus.CLOSED,
        ticketId: 't1',
        userId: 'admin-1',
      },
    });
    expect(emit).toHaveBeenCalledWith(
      'ticket.status_changed',
      expect.objectContaining({ requesterEmail: 'cliente@x.test' }),
    );
  });
});
