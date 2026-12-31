import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { MailInboundListener } from './mail-inbound.listener';
import { CommentsService } from '../comments.service';
import { PrismaService } from '../../prisma/prisma.service';
import { Role } from '@prisma/client';

describe('MailInboundListener', () => {
  const reserve = jest.fn();
  let listener: MailInboundListener;
  let commentsService: jest.Mocked<CommentsService>;
  let prismaService: PrismaService;

  beforeEach(async () => {
    reserve.mockReset().mockResolvedValue({ count: 1 });
    commentsService = {
      withTransaction: jest.fn().mockReturnThis(),
      create: jest.fn(),
    } as any;

    const mockPrisma = {
      $transaction: jest.fn(async (run) =>
        run({ inboundMailReceipt: { createMany: reserve } }),
      ),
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
