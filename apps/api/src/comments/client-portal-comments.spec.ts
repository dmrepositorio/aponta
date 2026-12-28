import { NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PERMISSIONS_KEY } from '../auth/decorators/require-permission.decorator';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { legacyMaskAccess } from './mask-access.testing';

// Issue #903: o cliente via "Falha ao carregar os comentários" no próprio chamado.
describe('comentários lidos pelo portal do cliente', () => {
  const master = {
    id: 'm1',
    role: Role.CLIENT_MASTER,
    organizationId: 'org-1',
  };
  const publicComment = {
    id: 'c1',
    isInternal: false,
    author: { id: 'a1', name: 'Atendente', role: Role.AGENT },
  };
  const prisma = {
    ticket: { findFirst: jest.fn() },
    comment: { findMany: jest.fn() },
  };
  const service = new CommentsService(
    prisma as never,
    {} as never,
    legacyMaskAccess(),
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.ticket.findFirst.mockResolvedValue({ id: 't1' });
    prisma.comment.findMany.mockResolvedValue([publicComment]);
  });

  it('a leitura aceita o portal; publicar continua exigindo a comunicação interna', () => {
    const { create, findByTicket } = CommentsController.prototype;
    expect(Reflect.getMetadata(PERMISSIONS_KEY, findByTicket)).toEqual([
      'VIEW_ADD_INTERNAL_COMMUNICATION',
      'ACCESS_CLIENT_PORTAL',
    ]);
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, create) ??
        Reflect.getMetadata(PERMISSIONS_KEY, CommentsController),
    ).toEqual(['VIEW_ADD_INTERNAL_COMMUNICATION']);
  });

  it.each([Role.CLIENT, Role.CLIENT_MASTER, Role.AGENT])(
    '%s sem a comunicação interna nunca consulta notas internas',
    async (role) => {
      await service.findPublicByTicket('t1', { ...master, role });
      expect(prisma.comment.findMany.mock.calls[0][0].where).toEqual({
        ticketId: 't1',
        isInternal: false,
      });
    },
  );

  it('oculta o nome da equipe', async () => {
    const [comment] = await service.findPublicByTicket('t1', master);
    expect(comment.author).toMatchObject({ name: null, authorKind: 'TEAM' });
  });

  it('CLIENT_MASTER só lê chamado da própria organização', async () => {
    prisma.ticket.findFirst.mockResolvedValue(null);
    await expect(service.findPublicByTicket('t1', master)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.ticket.findFirst.mock.calls[0][0].where).toEqual({
      id: 't1',
      AND: [{ requester: { organizationId: 'org-1' } }],
    });
    expect(prisma.comment.findMany).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'findByTicket'],
    [false, 'findPublicByTicket'],
  ])('com a chave interna = %s o controller usa %s', async (held, method) => {
    const stub = { findByTicket: jest.fn(), findPublicByTicket: jest.fn() };
    const controller = new (CommentsController as any)(stub, {
      canReadTeamThread: async () => held,
    });
    await controller.findByTicket('t1', { user: master });
    expect(stub[method as keyof typeof stub]).toHaveBeenCalledWith(
      't1',
      master,
    );
  });
});
