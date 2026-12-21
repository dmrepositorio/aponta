import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma, Role } from '@prisma/client';
import { legacyMaskAccess } from '../comments/mask-access.testing';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { TicketOperationContext } from '../tickets/ticket-operation-context';
import { legacyTransitionAccess } from '../tickets/ticket-transition-access.testing';

type PrismaModelFakes = Record<string, Record<string, jest.Mock>>;

/**
 * Contexto das operações `ticket-*.ts` com Prisma de mentira, para testar cada função sem montar o
 * TicketsService (#605). Cada modelo citado em `models` vira um objeto de `jest.fn()`; quem testa
 * define só as respostas que o caminho usa. Sem `deskAccess` nem `scope`: decide por perfil, a flag
 * desligada de hoje.
 */
export function fakeTicketOperationContext(models: PrismaModelFakes = {}) {
  const prisma = {
    ticketAudit: { create: jest.fn().mockResolvedValue({}) },
    businessHour: { findMany: jest.fn().mockResolvedValue([]) },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    ...models,
  } as PrismaModelFakes;
  // GH-710: executa o callback diretamente (sem banco real); erros propagam como em rollback.
  (prisma as Record<string, unknown>)['$transaction'] = jest.fn(
    (cb: (tx: unknown) => Promise<unknown>) => cb(prisma),
  );
  const emit = jest.fn();
  // findOne retorna {} por padrão; testes que precisam de 404 sobrescrevem com
  // findOne.mockRejectedValue(new NotFoundException(...)). Ver GH-710.
  const findOne = jest.fn().mockResolvedValue({});
  const log = jest.fn();
  const ctx: TicketOperationContext = {
    prisma: prisma as unknown as PrismaService,
    eventEmitter: { emit } as unknown as EventEmitter2,
    maskAccess: legacyMaskAccess(),
    transitionAccess: legacyTransitionAccess(),
    logger: { log } as unknown as Logger,
    findOne,
  };
  return { ctx, prisma, emit, findOne, log };
}

/** ADMIN não fica preso à lista da mesa (escopo diferente de ASSIGNED), então a trava da mesa não interfere. */
export const ticketOperationAdmin: CurrentUserPayload = {
  id: 'admin-1',
  role: Role.ADMIN,
} as CurrentUserPayload;

export function prismaKnownRequestError(
  code: string,
  meta: Record<string, unknown> = {},
) {
  return new Prisma.PrismaClientKnownRequestError('erro simulado do prisma', {
    code,
    clientVersion: '7.10.0',
    meta,
  });
}
