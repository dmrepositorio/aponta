import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { linkWorklogAttachments } from './worklog-attachments';

function database(found: string[]) {
  const findMany = jest.fn().mockResolvedValue(found.map((id) => ({ id })));
  const updateMany = jest.fn().mockResolvedValue({ count: found.length });
  return {
    findMany,
    updateMany,
    tx: {
      ticketAttachment: { findMany, updateMany },
    } as unknown as Prisma.TransactionClient,
  };
}

const base = { ticketId: 't1', uploaderId: 'u1', worklogId: 'w1' };

describe('linkWorklogAttachments', () => {
  it('não consulta o banco sem anexos', async () => {
    const db = database([]);
    await linkWorklogAttachments(db.tx, { ...base, ids: undefined });
    await linkWorklogAttachments(db.tx, { ...base, ids: [] });
    expect(db.findMany).not.toHaveBeenCalled();
    expect(db.updateMany).not.toHaveBeenCalled();
  });

  it('vincula ao apontamento só anexos soltos do chamado e de quem aponta', async () => {
    const db = database(['a1', 'a2']);
    await linkWorklogAttachments(db.tx, { ...base, ids: ['a1', 'a2', 'a1'] });
    expect(db.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['a1', 'a2'] },
        ticketId: 't1',
        uploaderId: 'u1',
        worklogId: null,
        commentId: null,
      },
      select: { id: true },
    });
    expect(db.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['a1', 'a2'] } },
      data: { worklogId: 'w1' },
    });
  });

  it('vincula também à resposta quando ela existe', async () => {
    const db = database(['a1']);
    await linkWorklogAttachments(db.tx, {
      ...base,
      ids: ['a1'],
      commentId: 'c1',
    });
    expect(db.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['a1'] } },
      data: { worklogId: 'w1', commentId: 'c1' },
    });
  });

  it('recusa anexo de outro chamado, de outra pessoa ou já vinculado', async () => {
    const db = database(['a1']);
    await expect(
      linkWorklogAttachments(db.tx, { ...base, ids: ['a1', 'a2'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(db.updateMany).not.toHaveBeenCalled();
  });
});
