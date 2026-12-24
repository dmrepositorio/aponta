import {
  ConflictException,
  ForbiddenException,
  Injectable,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { DeskAccess } from '../service-desks/desk-access';
import { assertListedAgentMayMutate } from '../service-desks/desk-policy';
import { ScopeAccess } from '../core/security/scope-access';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  acceptanceInput,
  cancellationInput,
  confirmationInput,
  validateAcceptance,
} from './ticket-acceptance-input';

const isClient = (role: Role) => role === 'CLIENT' || role === 'CLIENT_MASTER';
const publicFields = {
  id: true,
  mode: true,
  status: true,
  summary: true,
  createdAt: true,
  confirmedAt: true,
  signerName: true,
} as const;
const requesterSelect = {
  requesterId: true,
  requester: { select: { name: true, active: true, role: true } },
} as const;
type Recipient = Prisma.TicketGetPayload<{ select: typeof requesterSelect }>;

function staleRequest() {
  return new ConflictException(
    'O pedido mudou. Atualize o chamado antes de continuar.',
  );
}

@Injectable()
export class TicketAcceptanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly permissions: PermissionsService,
    private readonly scope: ScopeAccess,
    private readonly deskAccess: DeskAccess,
  ) {}

  private async authorize(
    user: CurrentUserPayload,
    audience: 'staff' | 'client',
  ) {
    if (!this.flags.isEnabled('aceite-atendimento'))
      throw new NotFoundException();
    if (audience === 'client') {
      if (!isClient(user.role)) throw new ForbiddenException();
    } else {
      if (isClient(user.role)) throw new ForbiddenException();
      // Mesma exceção de ADMIN do PermissionsGuard enquanto vale o RBAC legado.
      const legacyAdmin =
        user.role === 'ADMIN' && !this.flags.isRbacPermissionOnly();
      if (
        !legacyAdmin &&
        !(await this.permissions.hasPermission(user.id, 'EDIT_TICKETS'))
      )
        throw new ForbiddenException();
    }
    return this.scope.ticketWhere(user);
  }

  private async recipient(
    db: Prisma.TransactionClient,
    id: string,
    scope: Prisma.TicketWhereInput,
    user: CurrentUserPayload,
  ) {
    const ticket = await db.ticket.findFirst({
      where: {
        id,
        AND: [scope],
        serviceDesk: {
          ticketSections: { some: { key: 'E_SIGNATURE', enabled: true } },
        },
      },
      select: {
        ...requesterSelect,
        serviceDesk: {
          select: {
            listedGroupsOnly: true,
            agents: { where: { id: user.id }, select: { id: true } },
            agentGroups: {
              where: { members: { some: { id: user.id } } },
              select: {
                members: { where: { id: user.id }, select: { id: true } },
              },
            },
          },
        },
      },
    });
    if (!ticket) throw new NotFoundException();
    if (isClient(user.role) && ticket.requesterId !== user.id)
      throw new ForbiddenException();
    // A leitura entre mesas não concede ao técnico o direito de alterar o chamado.
    let canManage = !isClient(user.role);
    if (canManage && ticket.serviceDesk.listedGroupsOnly) {
      const actor = await this.deskAccess.resolve(user);
      try {
        assertListedAgentMayMutate({ desk: ticket.serviceDesk, user, actor });
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
        canManage = false;
      }
    }
    return { ...ticket, canManage };
  }

  async read(id: string, user: CurrentUserPayload) {
    const client = isClient(user.role);
    const scope = await this.authorize(user, client ? 'client' : 'staff');
    const {
      requester,
      requesterId: currentRequesterId,
      canManage,
    } = await this.recipient(this.prisma, id, scope, user);
    const record = await this.prisma.ticketAcceptance.findFirst({
      where: {
        ticketId: id,
        status: { not: 'CANCELLED' },
        ...(client ? { requesterId: user.id, mode: 'REMOTE' } : {}),
      },
      select: {
        ...publicFields,
        requesterId: !client,
        strokes: canManage,
        requestedBy: client ? false : { select: { name: true } },
      },
    });
    const previousRequester =
      !client &&
      record?.mode === 'REMOTE' &&
      record.status === 'PENDING' &&
      record.requesterId !== currentRequesterId;
    const response = {
      requesterName: previousRequester
        ? 'Solicitante anterior'
        : requester.name,
      canManage,
      canRequestRemote:
        canManage && requester.active && isClient(requester.role),
    };
    if (!record) return { ...response, acceptance: null };
    const {
      requestedBy,
      strokes,
      requesterId: _requesterId,
      ...acceptance
    } = record;
    return {
      ...response,
      acceptance: client
        ? acceptance
        : {
            ...acceptance,
            requestedByName: requestedBy.name,
            ...(strokes ? { strokes } : {}),
          },
    };
  }

  private async write(
    id: string,
    user: CurrentUserPayload,
    audience: 'client' | 'staff',
    run: (tx: Prisma.TransactionClient, ticket: Recipient) => Promise<unknown>,
  ) {
    const scope = await this.authorize(user, audience);
    return this.prisma.$transaction(async (tx) => {
      // Serializa a decisão com uma eventual troca de solicitante no mesmo chamado.
      await tx.$queryRaw`SELECT id FROM "Ticket" WHERE id = ${id} FOR UPDATE`;
      const ticket = await this.recipient(tx, id, scope, user);
      if (audience === 'staff' && !ticket.canManage)
        throw new ForbiddenException();
      return run(tx, ticket);
    });
  }

  async create(id: string, body: unknown, user: CurrentUserPayload) {
    const input = validateAcceptance(acceptanceInput, body);
    try {
      return await this.write(id, user, 'staff', async (tx, ticket) => {
        if (input.requesterId !== ticket.requesterId) throw staleRequest();
        if (
          input.mode === 'REMOTE' &&
          (!ticket.requester.active || !isClient(ticket.requester.role))
        )
          throw staleRequest();
        return tx.ticketAcceptance.create({
          data: {
            ticketId: id,
            requesterId: ticket.requesterId,
            requestedById: user.id,
            summary: input.summary,
            version: 1,
            mode: input.mode,
            ...(input.mode === 'IN_PERSON'
              ? {
                  status: 'CONFIRMED',
                  signerName: input.signerName,
                  strokes: input.strokes,
                  confirmedAt: new Date(),
                }
              : { status: 'PENDING' }),
          },
          select: { id: true },
        });
      });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw staleRequest();
      if (error instanceof HttpException) throw error;
      // Erros do Prisma podem incluir os argumentos da escrita, inclusive o traço.
      throw new InternalServerErrorException(
        'Não foi possível registrar o aceite.',
      );
    }
  }

  async confirm(
    id: string,
    requestId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    validateAcceptance(confirmationInput, body);
    return this.write(id, user, 'client', async (tx, ticket) => {
      const result = await tx.ticketAcceptance.updateMany({
        where: {
          ticketId: id,
          id: requestId,
          requesterId: user.id,
          mode: 'REMOTE',
          status: 'PENDING',
        },
        data: {
          status: 'CONFIRMED',
          signerName: ticket.requester.name,
          confirmedById: user.id,
          confirmedAt: new Date(),
        },
      });
      if (result.count !== 1) throw staleRequest();
      return { id: requestId };
    });
  }

  async cancel(
    id: string,
    requestId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    validateAcceptance(cancellationInput, body);
    return this.write(id, user, 'staff', async (tx) => {
      const result = await tx.ticketAcceptance.updateMany({
        where: {
          ticketId: id,
          id: requestId,
          mode: 'REMOTE',
          status: 'PENDING',
        },
        data: {
          status: 'CANCELLED',
          cancelledById: user.id,
          cancelledAt: new Date(),
        },
      });
      if (result.count !== 1) throw staleRequest();
      return { id: requestId };
    });
  }
}
