import { Role } from '@prisma/client';
import { CommentsService } from '../comments/comments.service';
import { AttachmentsService } from '../tickets/attachments.service';
import { addWorklogAttachment } from './worklog-attachments';

const file = {
  filename: 'x.pdf',
  originalName: 'laudo.pdf',
  mimeType: 'application/pdf',
  fileUrl: '/uploads/x.pdf',
};

function setup(worklog: { authorId: string } | null) {
  const create = jest.fn().mockResolvedValue({ id: 'att-1' });
  const findFirst = jest.fn().mockResolvedValue(worklog);
  const ctx = {
    prisma: { worklog: { findFirst }, ticketAttachment: { create } },
    permissions: { hasPermission: async () => false },
    flags: { isRbacPermissionOnly: () => false },
  } as never;
  const attach = (role: Role) =>
    addWorklogAttachment(ctx, 't-1', 'wl-1', file, {
      id: 'me',
      role,
    } as never);
  return { attach, create, findFirst };
}

describe('anexo do apontamento (#732)', () => {
  it('grava o arquivo ligado ao apontamento e ao chamado', async () => {
    const { attach, create, findFirst } = setup({ authorId: 'me' });
    await attach(Role.AGENT);
    expect(findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'wl-1',
      ticketId: 't-1',
      voidedAt: null,
    });
    expect(create.mock.calls[0][0].data).toEqual({
      ...file,
      ticketId: 't-1',
      worklogId: 'wl-1',
      uploaderId: 'me',
    });
  });

  it.each([
    ['apontamento de outro técnico', Role.AGENT, 'outro', 403],
    ['cliente', Role.CLIENT, 'me', 403],
  ])('recusa: %s', async (_case, role, authorId, status) => {
    const { attach, create } = setup({ authorId });
    await expect(attach(role)).rejects.toMatchObject({ status });
    expect(create).not.toHaveBeenCalled();
  });

  it('ADMIN anexa ao que lançou em nome de outro', async () => {
    const { attach, create } = setup({ authorId: 'outro' });
    await attach(Role.ADMIN);
    expect(create).toHaveBeenCalled();
  });

  it('404 se o apontamento não é deste chamado', async () => {
    await expect(setup(null).attach(Role.ADMIN)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('a lista de anexos do chamado, que o cliente lê, só traz os enviados como resposta', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const attachments = new AttachmentsService(
      { ticketAttachment: { findMany } } as never,
      {} as never,
    );
    await attachments.findAllByTicket('t-1');
    expect(findMany.mock.calls[0][0].where).toEqual({
      ticketId: 't-1',
      OR: [{ worklogId: null }, { worklog: { replyCommentId: { not: null } } }],
    });
  });

  it('a resposta leva os anexos e não expõe o apontamento de origem', async () => {
    const reply = {
      id: 'c-1',
      content: 'feito',
      author: null,
      sourceWorklog: { attachments: [{ id: 'att-1' }] },
    };
    const comments = new CommentsService(
      {
        ticket: { findFirst: jest.fn().mockResolvedValue({ id: 't-1' }) },
        comment: { findMany: jest.fn().mockResolvedValue([reply]) },
      } as never,
      {} as never,
      {} as never,
    );
    const [published] = await comments.findPublicByTicket('t-1', {
      id: 'cli',
      role: Role.CLIENT,
    } as never);
    expect(published).toMatchObject({ attachments: [{ id: 'att-1' }] });
    expect(published).not.toHaveProperty('sourceWorklog');
  });
});
