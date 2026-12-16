import { Role } from '@prisma/client';
import { legacyMaskAccess } from '../comments/mask-access.testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { TicketsService } from './tickets.service';
import { legacyTransitionAccess } from './ticket-transition-access.testing';

/** A fachada liga `unassign` ao `unassignTicket` com o contexto do construtor (#708). */
describe('TicketsService.unassign (#708)', () => {
  it('tira o atendente do chamado pelo prisma do service', async () => {
    const ticket = { id: 't1', serviceDeskId: 'd1', agentId: 'ag-7' };
    // GH-710: unassignTicket envolve a gravação numa $transaction.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const prisma: any = {
      ticket: {
        findUnique: jest.fn().mockResolvedValue(ticket),
        update: jest.fn().mockResolvedValue({ id: 't1', agentId: null }),
      },
      serviceDesk: { findUnique: jest.fn().mockResolvedValue(null) },
      ticketAudit: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    const service = new TicketsService(
      prisma as unknown as PrismaService,
      { emit: jest.fn() } as unknown as EventEmitter2,
      legacyMaskAccess(),
      legacyTransitionAccess(),
    );

    await expect(
      service.unassign('t1', { id: 'admin-1', role: Role.ADMIN } as never),
    ).resolves.toEqual({ id: 't1', agentId: null });
    expect(prisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { agentId: null },
    });
  });
});
