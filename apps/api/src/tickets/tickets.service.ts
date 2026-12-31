import { AgendaAccess } from '../agenda/agenda-access';
import { PermissionsService } from '../permissions/permissions.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { CommercialCreationAccess } from './commercial-creation-access';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma, Ticket, TicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import {
  TicketColumnValuesQueryDto,
  TicketQueryDto,
} from './dto/ticket-query.dto';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import { MaskAccess } from '../comments/mask-access';
import { TicketTransitionAccess } from './ticket-transition-access';
import { ScopeAccess } from '../core/security/scope-access';
import { DeskAccess } from '../service-desks/desk-access';
import { TicketOperationContext } from './ticket-operation-context';
import { createTicket } from './ticket-creation';
import { findTicketColumnValues, findTickets } from './ticket-list-query';
import { allowedStatusesForReader, findTicketDetail } from './ticket-detail';
import {
  assignTicket,
  changeTicketServiceDesk,
  findTicketAudits,
  updateTicket,
  unassignTicket,
  updateTicketParent,
} from './ticket-field-updates';
import {
  cancelTicket,
  changeTicketStage,
  changeTicketStatus,
} from './ticket-status-change';
import { removeTicket } from './ticket-removal';
import { addTicketSlaHours } from './ticket-sla';

/**
 * Fachada dos chamados. As regras ficam nos arquivos `ticket-*.ts`, um por responsabilidade
 * (#605); aqui ficam a injeção, o clone de transação e a assinatura pública que controllers,
 * apontamentos e specs usam.
 */
@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);
  private readonly operations: TicketOperationContext;

  constructor(
    // Só as operações leem o prisma (via `operations`); o clone de transação recebe o seu.
    prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
    private readonly maskAccess: MaskAccess,
    private readonly transitionAccess: TicketTransitionAccess,
    // Opcional: specs que montam o service sem a flag seguem com o ator da mesa por perfil.
    @Optional() private readonly deskAccess?: DeskAccess,
    @Optional() private readonly scope?: ScopeAccess,
    @Optional() private readonly commercialAccess?: CommercialCreationAccess,
    @Optional() private readonly flags?: FeatureFlagsService,
    @Optional() private readonly permissions?: PermissionsService,
    @Optional() private readonly agendaAccess?: AgendaAccess,
  ) {
    this.operations = {
      prisma,
      eventEmitter,
      maskAccess,
      transitionAccess,
      deskAccess,
      scope,
      commercialAccess,
      flags,
      permissions,
      agendaAccess,
      logger: this.logger,
      findOne: (id, currentUser) => this.findOne(id, currentUser),
    };
  }

  withTransaction(
    database: Prisma.TransactionClient,
    afterCommit: Array<() => void>,
  ) {
    const events = {
      emit: (name: string, payload: unknown) => {
        afterCommit.push(() => {
          this.eventEmitter.emit(name, payload);
        });
        return true;
      },
    } as EventEmitter2;
    return new TicketsService(
      database as PrismaService,
      events,
      this.maskAccess,
      this.transitionAccess,
      this.deskAccess,
      this.scope,
      this.commercialAccess,
      this.flags,
      this.permissions,
      this.agendaAccess,
    );
  }

  /** Protocolo AP-<ano>-NNNN na mesma transação do insert; ver `ticket-creation.ts`. */
  create(dto: CreateTicketDto, user: CurrentUserPayload): Promise<Ticket> {
    return createTicket(this.operations, dto, user);
  }

  columnValues(
    query: TicketColumnValuesQueryDto,
    currentUser: CurrentUserPayload,
  ) {
    return findTicketColumnValues(this.operations, query, currentUser);
  }

  findAll(
    query: TicketQueryDto,
    currentUser: CurrentUserPayload,
  ): ReturnType<typeof findTickets> {
    return findTickets(this.operations, query, currentUser);
  }

  findOne(id: string, currentUser: CurrentUserPayload): Promise<Ticket> {
    return findTicketDetail(this.operations, id, currentUser);
  }

  /**
   * Fica na fachada (pública, sem chamador em produção) só porque
   * `desk-access-wiring.rbac-2e1.spec.ts` o chama direto; a regra está em
   * `ticket-detail.ts` (#605).
   */
  allowedStatusesForReader(
    ticket: Ticket & { serviceDesk?: unknown },
    currentUser: CurrentUserPayload,
  ): Promise<TicketStatus[]> {
    return allowedStatusesForReader(this.operations, ticket, currentUser);
  }

  update(
    id: string,
    dto: UpdateTicketDto,
    currentUser: CurrentUserPayload,
  ): Promise<Ticket> {
    return updateTicket(this.operations, id, dto, currentUser);
  }

  assign(
    id: string,
    agentId: string,
    currentUser: CurrentUserPayload,
  ): Promise<Ticket> {
    return assignTicket(this.operations, id, agentId, currentUser);
  }

  unassign(id: string, currentUser: CurrentUserPayload): Promise<Ticket> {
    return unassignTicket(this.operations, id, currentUser);
  }

  changeStage(
    id: string,
    stageId: string,
    currentUser: CurrentUserPayload,
  ): Promise<Ticket> {
    return changeTicketStage(this.operations, id, stageId, currentUser);
  }

  changeStatus(
    id: string,
    newStatus: TicketStatus,
    currentUser: CurrentUserPayload,
  ): Promise<Ticket> {
    return changeTicketStatus(this.operations, id, newStatus, currentUser);
  }

  remove(id: string, currentUser: CurrentUserPayload): Promise<{ id: string }> {
    return removeTicket(this.operations, id, currentUser);
  }

  cancel(id: string, currentUser: CurrentUserPayload): Promise<Ticket> {
    return cancelTicket(this.operations, id, currentUser);
  }

  addSlaHours(
    id: string,
    hours: number,
    currentUser: CurrentUserPayload,
  ): Promise<Ticket> {
    return addTicketSlaHours(this.operations, id, hours, currentUser);
  }

  changeServiceDesk(
    id: string,
    serviceDeskId: string,
    currentUser: CurrentUserPayload,
  ): Promise<Ticket> {
    return changeTicketServiceDesk(
      this.operations,
      id,
      serviceDeskId,
      currentUser,
    );
  }

  findAudits(id: string, currentUser: CurrentUserPayload) {
    return findTicketAudits(this.operations, id, currentUser);
  }

  updateParent(
    id: string,
    parentProtocol: string | null | undefined,
    currentUser: CurrentUserPayload,
  ) {
    return updateTicketParent(this.operations, id, parentProtocol, currentUser);
  }
}
