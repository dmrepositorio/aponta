import { ConflictException, NotFoundException } from '@nestjs/common';
import { unlink } from 'fs/promises';
import {
  fakeTicketOperationContext,
  prismaKnownRequestError,
  ticketOperationAdmin,
} from '../testing/fake-ticket-operation-context';
import { removeTicket } from './ticket-removal';

jest.mock('fs/promises', () => ({ unlink: jest.fn() }));

const deletable = {
  protocol: 'AP-2026-0001',
  requester: { organizationId: null },
  attachments: [] as { filename: string }[],
  worklogs: [] as { authorId: string; voidedAt: Date | null }[],
  preAppointments: [] as { authorId: string }[],
  _count: { subTickets: 0 },
};

function setup(row: unknown, transaction: jest.Mock = jest.fn()) {
  const fake = fakeTicketOperationContext({
    ticket: { findUnique: jest.fn().mockResolvedValue(row) },
    worklog: { findMany: jest.fn().mockResolvedValue([]) },
    preAppointment: { findMany: jest.fn().mockResolvedValue([]) },
  });
  (fake.prisma as Record<string, unknown>).$transaction = transaction;
  return fake;
}

describe('removeTicket (#605)', () => {
  beforeEach(() => jest.mocked(unlink).mockReset());

  it('chamado some entre a checagem de acesso e a leitura: 404', async () => {
    const { ctx, findOne } = setup(null);
    await expect(
      removeTicket(ctx, 't1', ticketOperationAdmin),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findOne).toHaveBeenCalledWith('t1', ticketOperationAdmin);
  });

  it('apontamento criado durante a exclusão (chave estrangeira): 409 pedindo nova tentativa', async () => {
    const { ctx, log } = setup(
      deletable,
      jest.fn().mockRejectedValue(prismaKnownRequestError('P2003')),
    );
    await expect(removeTicket(ctx, 't1', ticketOperationAdmin)).rejects.toThrow(
      /surgiu um apontamento ou sub-ticket durante a exclusão/,
    );
    expect(log).not.toHaveBeenCalled();
  });

  it('outro erro da transação sobe como veio', async () => {
    const boom = new Error('banco caiu');
    const { ctx } = setup(deletable, jest.fn().mockRejectedValue(boom));
    await expect(removeTicket(ctx, 't1', ticketOperationAdmin)).rejects.toBe(
      boom,
    );
  });

  it('arquivo de anexo que falha ao apagar não impede a exclusão', async () => {
    jest.mocked(unlink).mockRejectedValue(new Error('ENOENT'));
    const { ctx, log } = setup(
      { ...deletable, attachments: [{ filename: 'a.pdf' }] },
      jest.fn().mockResolvedValue(undefined),
    );
    await expect(
      removeTicket(ctx, 't1', ticketOperationAdmin),
    ).resolves.toEqual({ id: 't1' });
    expect(unlink).toHaveBeenCalledWith(
      expect.stringMatching(/uploads.a\.pdf$/),
    );
    expect(log).toHaveBeenCalledWith(
      'Ticket AP-2026-0001 excluído por admin-1',
    );
  });

  it('conflito no singular: 1 apontamento, 1 anulado e 1 sub-ticket', async () => {
    const { ctx } = setup({
      ...deletable,
      worklogs: [
        { authorId: 'u1', voidedAt: null },
        { authorId: 'u1', voidedAt: new Date() },
      ],
      _count: { subTickets: 1 },
    });
    const error = (await removeTicket(ctx, 't1', ticketOperationAdmin).catch(
      (caught: unknown) => caught,
    )) as ConflictException;
    expect(error).toBeInstanceOf(ConflictException);
    const body = error.getResponse() as { message: string; reasons: unknown[] };
    expect(body.message).toContain('tem 1 apontamento;');
    expect(body.message).toContain(
      'tem 1 apontamento anulado, que fica registrado para auditoria e não sai',
    );
    expect(body.message).toContain('tem 1 sub-ticket; exclua');
    expect(body.reasons).toEqual([
      { code: 'HAS_WORKLOGS', count: 1, items: [] },
      { code: 'HAS_VOIDED_WORKLOGS', count: 1 },
      { code: 'HAS_SUB_TICKETS', count: 1 },
    ]);
  });
});
