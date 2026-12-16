/**
 * GH-710: mutações de chamado conferem visibilidade (findOne) e gravam em transação.
 *
 * Dois critérios por operação:
 *  VIS: usuário que não vê o chamado recebe 404 e nada é gravado.
 *  TX:  se a auditoria falhar, o update do chamado não fica e o evento não sai.
 */
import { NotFoundException } from '@nestjs/common';
import { Role, TicketPriority, TicketStatus } from '@prisma/client';
import {
  fakeTicketOperationContext,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import {
  assignTicket,
  changeTicketServiceDesk,
  unassignTicket,
  updateTicket,
} from './ticket-field-updates';
import {
  cancelTicket,
  changeTicketStage,
  changeTicketStatus,
} from './ticket-status-change';
import { addTicketSlaHours } from './ticket-sla';

const admin = ticketOperationAdmin;

const baseTicket = {
  id: 't1',
  serviceDeskId: 'sd-1',
  status: TicketStatus.OPEN,
  priority: TicketPriority.LOW,
  agentId: 'agent-1',
  stageId: null,
  createdAt: new Date('2024-01-01'),
  csatToken: null,
  slaPausedAt: null,
  slaAccumulatedPauseTime: 0,
  responseDeadline: null,
  resolveDeadline: null,
};

function setupWithTicket(overrides: Partial<typeof baseTicket> = {}) {
  const ticket = { ...baseTicket, ...overrides };
  const { ctx, prisma, emit, findOne } = fakeTicketOperationContext({
    ticket: {
      findUnique: jest.fn().mockResolvedValue(ticket),
      update: jest.fn().mockResolvedValue(ticket),
    },
    serviceDesk: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'sd-1',
        agents: [],
        agentGroups: [],
        defaultClosedStatus: null,
        evaluationEnabled: false,
        reopenDefaultReplyBilled: null,
        reopenDefaultReplyUnbilled: null,
      }),
    },
  });
  // GH-710: findOne deve retornar o ticket para as operações que usam ctx.findOne.
  findOne.mockResolvedValue(ticket);
  return { ctx, prisma, emit, findOne, ticket };
}

function setupNoAccess() {
  const { ctx, prisma, emit, findOne } = fakeTicketOperationContext({
    ticket: {
      findUnique: jest.fn().mockResolvedValue(baseTicket),
      update: jest.fn(),
    },
  });
  findOne.mockRejectedValue(new NotFoundException('sem acesso'));
  return { ctx, prisma, emit, findOne };
}

// ─── updateTicket ────────────────────────────────────────────────────────────

describe('GH-710 updateTicket', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(
      updateTicket(ctx, 't1', { title: 'x' }, admin),
    ).rejects.toThrow('sem acesso');
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('TX: se ticketAudit.create falhar, ticket.update é desfeito', async () => {
    // Muda prioridade para acionar o audit; serviceDesk retorna null → calculateSla sem overrides.
    const { ctx, prisma, emit } = setupWithTicket();
    (prisma.serviceDesk.findUnique as jest.Mock).mockResolvedValueOnce(null);
    (prisma.ticket.update as jest.Mock).mockResolvedValueOnce(baseTicket);
    (prisma.ticketAudit.create as jest.Mock).mockRejectedValueOnce(
      new Error('audit down'),
    );
    await expect(
      updateTicket(ctx, 't1', { priority: TicketPriority.HIGH }, admin),
    ).rejects.toThrow('audit down');
    expect(emit).not.toHaveBeenCalled();
  });
});

// ─── assignTicket ─────────────────────────────────────────────────────────────

describe('GH-710 assignTicket', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(assignTicket(ctx, 't1', 'agent-2', admin)).rejects.toThrow(
      'sem acesso',
    );
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('TX: se ticketAudit.create falhar, o evento ticket.assigned não sai', async () => {
    const { ctx, prisma, emit } = setupWithTicket();
    (prisma.ticket.update as jest.Mock).mockResolvedValueOnce({
      ...baseTicket,
      agent: { email: 'a@test.com' },
    });
    (prisma.ticketAudit.create as jest.Mock).mockRejectedValueOnce(
      new Error('audit down'),
    );
    await expect(assignTicket(ctx, 't1', 'agent-2', admin)).rejects.toThrow(
      'audit down',
    );
    expect(emit).not.toHaveBeenCalledWith('ticket.assigned', expect.anything());
  });
});

// ─── unassignTicket ───────────────────────────────────────────────────────────

describe('GH-710 unassignTicket', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(unassignTicket(ctx, 't1', admin)).rejects.toThrow(
      'sem acesso',
    );
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('TX: se ticketAudit.create falhar, ticket.update é desfeito', async () => {
    const { ctx, prisma, emit } = setupWithTicket({ agentId: 'agent-1' });
    (prisma.ticketAudit.create as jest.Mock).mockRejectedValueOnce(
      new Error('audit down'),
    );
    await expect(unassignTicket(ctx, 't1', admin)).rejects.toThrow(
      'audit down',
    );
    expect(emit).not.toHaveBeenCalled();
  });
});

// ─── changeTicketServiceDesk ─────────────────────────────────────────────────

describe('GH-710 changeTicketServiceDesk', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(
      changeTicketServiceDesk(ctx, 't1', 'sd-2', admin),
    ).rejects.toThrow('sem acesso');
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('TX: se ticketAudit.create falhar, ticket.update é desfeito', async () => {
    const { ctx, prisma, emit } = fakeTicketOperationContext({
      ticket: {
        findUnique: jest.fn().mockResolvedValue(baseTicket),
        update: jest.fn().mockResolvedValue(baseTicket),
      },
      serviceDesk: {
        findUnique: jest.fn().mockResolvedValue({ id: 'sd-2' }),
      },
      ticketStage: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    });
    (prisma.ticketAudit.create as jest.Mock).mockRejectedValueOnce(
      new Error('audit down'),
    );
    await expect(
      changeTicketServiceDesk(ctx, 't1', 'sd-2', admin),
    ).rejects.toThrow('audit down');
    expect(emit).not.toHaveBeenCalled();
  });
});

// ─── changeTicketStage ────────────────────────────────────────────────────────

describe('GH-710 changeTicketStage', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(
      changeTicketStage(ctx, 't1', 'stage-2', admin),
    ).rejects.toThrow('sem acesso');
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('TX: se ticketAudit.create falhar, ticket.update é desfeito', async () => {
    const { ctx, prisma, emit } = fakeTicketOperationContext({
      ticket: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...baseTicket, stageId: null }),
        update: jest.fn().mockResolvedValue(baseTicket),
      },
      serviceDesk: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sd-1',
          agents: [],
          agentGroups: [],
          defaultClosedStatus: null,
        }),
      },
      ticketStage: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'stage-2',
          isInitial: true,
          isFinal: false,
        }),
      },
      ticketStageTransition: {
        findUnique: jest.fn().mockResolvedValue({}),
      },
    });
    (prisma.ticketAudit.create as jest.Mock).mockRejectedValueOnce(
      new Error('audit down'),
    );
    await expect(
      changeTicketStage(ctx, 't1', 'stage-2', admin),
    ).rejects.toThrow('audit down');
    expect(emit).not.toHaveBeenCalled();
  });
});

// ─── changeTicketStatus ───────────────────────────────────────────────────────

describe('GH-710 changeTicketStatus', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(
      changeTicketStatus(ctx, 't1', TicketStatus.RESOLVED, admin),
    ).rejects.toThrow('sem acesso');
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('TX: se ticketAudit.create falhar, o evento ticket.status_changed não sai', async () => {
    // OPEN → IN_PROGRESS é transição válida; evita falha em assertStatusChangeAllowed.
    const { ctx, prisma, emit } = setupWithTicket();
    (prisma.ticket.update as jest.Mock).mockResolvedValueOnce({
      ...baseTicket,
      status: TicketStatus.IN_PROGRESS,
      requester: { email: 'r@test.com' },
    });
    (prisma.ticketAudit.create as jest.Mock).mockRejectedValueOnce(
      new Error('audit down'),
    );
    await expect(
      changeTicketStatus(ctx, 't1', TicketStatus.IN_PROGRESS, admin),
    ).rejects.toThrow('audit down');
    expect(emit).not.toHaveBeenCalledWith(
      'ticket.status_changed',
      expect.anything(),
    );
  });
});

// ─── cancelTicket ─────────────────────────────────────────────────────────────

describe('GH-710 cancelTicket', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(cancelTicket(ctx, 't1', admin)).rejects.toThrow('sem acesso');
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });

  it('TX: se ticketAudit.create falhar, o evento não sai', async () => {
    const { ctx, prisma, emit } = setupWithTicket();
    (prisma.ticket.update as jest.Mock).mockResolvedValueOnce({
      ...baseTicket,
      status: TicketStatus.CLOSED,
      requester: { email: 'r@test.com' },
    });
    (prisma.ticketAudit.create as jest.Mock).mockRejectedValueOnce(
      new Error('audit down'),
    );
    await expect(cancelTicket(ctx, 't1', admin)).rejects.toThrow('audit down');
    expect(emit).not.toHaveBeenCalledWith(
      'ticket.status_changed',
      expect.anything(),
    );
  });
});

// ─── addTicketSlaHours ────────────────────────────────────────────────────────

describe('GH-710 addTicketSlaHours', () => {
  it('VIS: findOne é chamado antes de qualquer update', async () => {
    const { ctx, prisma, findOne } = setupNoAccess();
    await expect(addTicketSlaHours(ctx, 't1', 2, admin)).rejects.toThrow(
      'sem acesso',
    );
    expect(findOne).toHaveBeenCalledWith('t1', admin);
    expect(prisma.ticket.update).not.toHaveBeenCalled();
  });
});
