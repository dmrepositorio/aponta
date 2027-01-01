import { FeatureFlagsService } from '../../feature-flags/feature-flags.service';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { MailInboundListener } from './mail-inbound.listener';
import { CommentsService } from '../comments.service';
import { PrismaService } from '../../prisma/prisma.service';
import { Role } from '@prisma/client';

describe('MailInboundListener', () => {
  const enabled = jest.fn();
  const comments = jest.fn();
  const reserve = jest.fn();
  let listener: MailInboundListener;
  let commentsService: jest.Mocked<CommentsService>;
  let prismaService: PrismaService;

  beforeEach(async () => {
    enabled.mockReset().mockReturnValue(true);
    comments.mockReset();
    reserve.mockReset().mockResolvedValue({ count: 1 });
    commentsService = {
      withTransaction: jest.fn().mockReturnThis(),
      create: jest.fn(),
    } as any;

    const mockPrisma = {
      $transaction: jest.fn(async (run) =>
        run({ inboundMailReceipt: { createMany: reserve } }),
      ),
      comment: { findMany: comments },
      ticket: {
        findUnique: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailInboundListener,
        { provide: FeatureFlagsService, useValue: { isEnabled: enabled } },
        { provide: CommentsService, useValue: commentsService },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    listener = module.get<MailInboundListener>(MailInboundListener);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  it('should ignore emails without ticket protocol', async () => {
    await listener.handleInboundEmail({
      deliveryKey: 'a'.repeat(64),
      subject: 'Hello without ticket protocol',
      textBody: 'hello',
      fromAddress: 'user@test.com',
    });
    expect(prismaService.user.findUnique).not.toHaveBeenCalled();
  });

  it('should create comment if protocol, ticket, and user match', async () => {
    (prismaService.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'usr1',
      role: Role.CLIENT,
      email: 'user@test.com',
      organizationId: null,
    });

    (prismaService.ticket.findUnique as jest.Mock).mockResolvedValue({
      id: 'tkt1',
      protocol: 'AP-2026-0000001',
    });

    await listener.handleInboundEmail({
      deliveryKey: 'a'.repeat(64),
      subject: 'Re: [Aponta] Nova resposta no chamado AP-2026-0000001',
      textBody: 'Este é meu email reply',
      fromAddress: 'user@test.com',
    });

    expect(prismaService.ticket.findUnique).toHaveBeenCalledWith({
      where: { protocol: 'AP-2026-0000001' },
    });

    expect(commentsService.create).toHaveBeenCalledWith(
      'tkt1',
      { content: 'Este é meu email reply', isInternal: false },
      {
        id: 'usr1',
        role: Role.CLIENT,
        email: 'user@test.com',
        organizationId: null,
      },
    );
  });

  it('should trim reply signatures from the email', async () => {
    (prismaService.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'usr1',
      role: Role.CLIENT,
      email: 'user@test.com',
      organizationId: null,
    });

    (prismaService.ticket.findUnique as jest.Mock).mockResolvedValue({
      id: 'tkt1',
      protocol: 'AP-2026-0000001',
    });

    await listener.handleInboundEmail({
      deliveryKey: 'a'.repeat(64),
      subject: 'Re: [Aponta] Nova resposta no chamado AP-2026-0000001',
      textBody:
        'Este é o novo comentário\n\nOn Sun, 4 Oct 2026 at 10:00, suporte@aponta.com escreveu:\n> Isto é texto antigo.',
      fromAddress: 'user@test.com',
    });

    expect(commentsService.create).toHaveBeenCalledWith(
      'tkt1',
      { content: 'Este é o novo comentário', isInternal: false },
      expect.any(Object),
    );
  });
  const reply = {
    subject: 'Re: AP-2026-0007',
    fromAddress: 'user@example.invalid',
    textBody: 'Resposta',
    deliveryKey: 'a'.repeat(64),
  };

  describe('confirmação da entrega', () => {
    beforeEach(() => {
      (prismaService.ticket.findUnique as jest.Mock).mockResolvedValue({
        id: 't1',
      });
      (prismaService.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'u1',
        email: reply.fromAddress,
        role: Role.CLIENT,
      });
    });

    const threaded = {
      ...reply,
      subject: 'Teste concluído',
      replyCommentIds: ['c1'],
    };
    const original = {
      ticket: { id: 't1', protocol: 'AP-2026-0007', requesterId: 'u1' },
    };
    it.each(['Teste concluído', ''])(
      'associa pelo comentário público com assunto "%s"',
      async (subject) => {
        comments.mockResolvedValue([original]);
        await expect(
          listener.handleInboundEmail({ ...threaded, subject }),
        ).resolves.toBe('created');
        expect(comments).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: { in: ['c1'] }, isInternal: false },
          }),
        );
        expect(commentsService.create).toHaveBeenCalledWith(
          't1',
          expect.objectContaining({ content: 'Resposta' }),
          expect.objectContaining({ id: 'u1' }),
        );
      },
    );
    it('não tenta outro chamado se a referência for inválida, ambígua ou de outro solicitante', async () => {
      const other = {
        ticket: { id: 't2', protocol: 'AP-2026-0008', requesterId: 'u2' },
      };
      comments
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([original, other])
        .mockResolvedValueOnce([other])
        .mockResolvedValueOnce([original]);
      for (const overrides of [
        { subject: reply.subject },
        { replyCommentIds: ['c1', 'c2'] },
        {},
        { subject: 'AP-2026-0008' },
      ]) {
        await expect(
          listener.handleInboundEmail({ ...threaded, ...overrides }),
        ).resolves.toBe('ignored');
      }
      expect(reserve).not.toHaveBeenCalled();
      expect(commentsService.create).not.toHaveBeenCalled();
    });
    it('preserva somente a busca antiga quando a flag está desligada', async () => {
      enabled.mockReturnValue(false);
      await expect(listener.handleInboundEmail(threaded)).resolves.toBe(
        'ignored',
      );
      await expect(listener.handleInboundEmail(reply)).resolves.toBe('created');
      expect(comments).not.toHaveBeenCalled();
    });
    it('preserva respostas que começam com Em', async () => {
      await expect(
        listener.handleInboundEmail({ ...reply, textBody: 'Em teste agora' }),
      ).resolves.toBe('created');
    });
    it('reconhece o recibo existente sem emitir outro comentário', async () => {
      reserve.mockResolvedValueOnce({ count: 0 });
      await expect(listener.handleInboundEmail(reply)).resolves.toBe(
        'duplicate',
      );
      expect(commentsService.create).not.toHaveBeenCalled();
    });
    it('propaga falhas de gravação para repetir a entrega', async () => {
      commentsService.create.mockRejectedValueOnce(new Error('indisponível'));
      await expect(listener.handleInboundEmail(reply)).rejects.toThrow(
        'indisponível',
      );
    });
    it('descarta acesso negado sem confirmar a existência do chamado', async () => {
      commentsService.create.mockRejectedValueOnce(new NotFoundException());
      await expect(listener.handleInboundEmail(reply)).resolves.toBe('ignored');
    });
    it('descarta protocolo inexistente, autor desconhecido e resposta só com citação', async () => {
      (prismaService.ticket.findUnique as jest.Mock).mockResolvedValueOnce(
        null,
      );
      await expect(listener.handleInboundEmail(reply)).resolves.toBe('ignored');
      (prismaService.user.findUnique as jest.Mock).mockResolvedValueOnce(null);
      await expect(listener.handleInboundEmail(reply)).resolves.toBe('ignored');
      await expect(
        listener.handleInboundEmail({ ...reply, textBody: '> anterior' }),
      ).resolves.toBe('ignored');
      expect(reserve).not.toHaveBeenCalled();
      expect(commentsService.create).not.toHaveBeenCalled();
    });
  });
});
