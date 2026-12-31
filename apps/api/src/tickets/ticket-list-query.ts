import { Prisma, Ticket, TicketStatus } from '@prisma/client';
import { escapeLikePattern } from '../common/escape-like-pattern';
import { SLA_PAUSE_STATUSES } from '../service-desks/desk-policy';
import { CurrentUserPayload } from './decorators/current-user.decorator';
import {
  TICKET_SORT_FIELDS,
  TicketQueryDto,
  TicketColumnValuesQueryDto,
  TicketSortField,
} from './dto/ticket-query.dto';
import {
  TicketOperationContext,
  ticketWhereFor,
} from './ticket-operation-context';
import { columnConditions, columnRule } from './ticket-column-filters';
import { pageIndicators, TicketIndicators } from './ticket-indicators';
import { decorateWithSlaStatus } from './ticket-sla';

/** Mirrors ReportsService's CLOSED_STATUSES — a closed/resolved ticket is
 * never "open", "unassigned-and-open" or "overdue" in the dashboard's KPI
 * semantics, so query filters that rely on that distinction reuse it. */
export const CLOSED_STATUSES: TicketStatus[] = [
  TicketStatus.RESOLVED,
  TicketStatus.CLOSED,
];

/**
 * Relations the ticket List/Kanban need to show real names instead of raw
 * UUIDs (SPEC DMTE-137 D5/D7: Cliente, Mesa de serviço, Responsável,
 * Solicitante, Estágio columns/card fields) — shared by both `findAll`
 * query paths (normal page and the in-memory "overdue" candidate fetch).
 */
const TICKET_LIST_INCLUDE = {
  requester: {
    select: {
      id: true,
      name: true,
      email: true,
      organizationId: true,
      organization: { select: { id: true, name: true } },
    },
  },
  agent: { select: { id: true, name: true } },
  serviceDesk: { select: { id: true, name: true, displayName: true } },
  stage: { select: { id: true, name: true } },
} satisfies Prisma.TicketInclude;

/** Telefone e ramal do solicitante são dado pessoal: só a equipe os recebe (DMTE-502). */
function ticketListInclude(canViewContact: boolean) {
  if (!canViewContact) return TICKET_LIST_INCLUDE;
  return {
    ...TICKET_LIST_INCLUDE,
    requester: {
      select: {
        ...TICKET_LIST_INCLUDE.requester.select,
        phone: true,
        extension: true,
      },
    },
  } satisfies Prisma.TicketInclude;
}

type TicketOrder = Prisma.TicketOrderByWithRelationInput;

function ticketListOrder(query: TicketQueryDto): TicketOrder | TicketOrder[] {
  const sortDir = query.sortDir ?? 'desc';
  const field = TICKET_SORT_FIELDS.find((name) => name === query.sortBy);
  if (!field) return { createdAt: 'desc' };

  const columns: Partial<Record<TicketSortField, TicketOrder>> = {
    organizationName: { requester: { organization: { name: sortDir } } },
    source: { source: sortDir },
    stageName: { stage: { name: sortDir } },
    serviceDeskName: { serviceDesk: { name: sortDir } },
    resourceGroup: { resourceGroup: sortDir },
    agentName: { agent: { name: sortDir } },
    requesterName: { requester: { name: sortDir } },
    requesterEmail: { requester: { email: sortDir } },
  };
  const column = columns[field];
  // Preserve the original scalar ordering for legacy fields. New columns
  // often repeat across tickets, so break ties before applying pagination.
  if (!column) return { [field]: sortDir };
  return [column, { id: 'asc' }];
}

function listWhere(
  baseWhere: Prisma.TicketWhereInput,
  query: TicketQueryDto,
  currentUser: CurrentUserPayload,
  omitColumn?: string,
) {
  const conditions = columnConditions(query.columnFilters, omitColumn);
  const where: Prisma.TicketWhereInput = { ...baseWhere };
  // `requester` is the one key both TenantHelper (CLIENT_MASTER's org
  // scope) and the Busca avançada filters (organizationId, requesterQuery)
  // can write to. Collecting every condition here and ANDing them —
  // instead of letting a later `where.requester = {...}` assignment
  // silently replace the TenantHelper scope — is what stops a
  // CLIENT_MASTER from reading another organization's tickets by sending
  // `organizationId`/`requesterQuery` in the query string.
  const requesterConditions: Prisma.UserWhereInput[] = [];
  if (baseWhere.requester) {
    requesterConditions.push(baseWhere.requester as Prisma.UserWhereInput);
  }
  if (query.serviceDeskId) {
    where.serviceDeskId = query.serviceDeskId;
  }
  if (query.organizationId) {
    requesterConditions.push({ organizationId: query.organizationId });
  }
  if (query.status) {
    where.status = query.status;
  }
  if (query.priority) {
    where.priority = query.priority;
  }
  if (query.notClosed === 'true' && !where.status) {
    where.status = { notIn: CLOSED_STATUSES };
  }
  if (query.search) {
    // O `contains` do Prisma não escapa os curingas do LIKE: sem isto `%` e `_`
    // casariam tudo e a barra invertida nunca casaria. Escapa com a barra
    // invertida, o escape padrão do Postgres, em todos os ramos.
    const term = escapeLikePattern(query.search);
    where.OR = [
      { title: { contains: term, mode: 'insensitive' } },
      { protocol: { contains: term, mode: 'insensitive' } },
      // GH-370: casa o texto visível derivado (sem nome de tag nem atributo);
      // só a linha ainda sem `descriptionText` cai na descrição crua.
      { descriptionText: { contains: term, mode: 'insensitive' } },
      {
        AND: [
          { descriptionText: null },
          { description: { contains: term, mode: 'insensitive' } },
        ],
      },
    ];
  }
  if (query.number) {
    where.protocol = {
      contains: escapeLikePattern(query.number),
      mode: 'insensitive',
    };
  }
  if (query.titleContains) {
    where.title = {
      contains: escapeLikePattern(query.titleContains),
      mode: 'insensitive',
    };
  }
  if (query.requesterQuery) {
    const requesterTerm = escapeLikePattern(query.requesterQuery);
    requesterConditions.push({
      OR: [
        { name: { contains: requesterTerm, mode: 'insensitive' } },
        { email: { contains: requesterTerm, mode: 'insensitive' } },
      ],
    });
  }
  if (requesterConditions.length === 1) {
    where.requester = requesterConditions[0];
  } else if (requesterConditions.length > 1) {
    where.requester = { AND: requesterConditions };
  }
  if (query.stageId) {
    where.stageId = query.stageId;
  }
  if (query.dateFrom || query.dateTo) {
    const field = query.dateField ?? 'createdAt';
    where[field] = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
    };
  }
  if (query.agentId) {
    where.agentId = query.agentId;
  }
  if (query.agentIds && query.agentIds.length > 0) {
    where.agentId = { in: query.agentIds };
  }

  // These mirror the exact KPI definitions ReportsService.getSummary()
  // uses for "Resumo de tickets", so a dashboard KPI and the ticket list
  // it links to ("Meus" -> ?mine=true, "Não atendidos" -> ?unassigned=true,
  // "Pausados" -> ?paused=true) always agree on what they counted.
  // "Em andamento" needs no new filter — it's just ?status=IN_PROGRESS.
  const wantsMine = query.mine === 'true';
  const wantsUnassigned = query.unassigned === 'true';
  const wantsPaused = query.paused === 'true';
  const wantsOverdue = query.overdue === 'true';

  if (wantsMine) {
    where.agentId = currentUser.id;
  }
  if (wantsUnassigned) {
    where.agentId = null;
    // "Não atendidos" counts an open ticket with no agent — never a
    // closed/resolved one — so constrain status unless the caller
    // already asked for a specific one.
    if (!where.status) {
      where.status = { notIn: CLOSED_STATUSES };
    }
  }
  if (wantsPaused) {
    where.status = { in: SLA_PAUSE_STATUSES };
  }
  // Busca avançada "Fechados" shortcut (D4): an explicit `status` still
  // wins, same precedence as every other aggregate flag above.
  if (query.closedOnly === 'true' && !where.status) {
    where.status = { in: CLOSED_STATUSES };
  }

  if (wantsOverdue && !where.status) where.status = { notIn: CLOSED_STATUSES };
  return conditions.length
    ? {
        ...where,
        AND: [...(where.AND ? [where.AND].flat() : []), ...conditions],
      }
    : where;
}

export async function findTickets(
  ctx: TicketOperationContext,
  query: TicketQueryDto,
  currentUser: CurrentUserPayload,
): Promise<{
  data: (Ticket & { indicators?: TicketIndicators })[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}> {
  const scope = await ticketWhereFor(ctx, currentUser);
  const where = listWhere(scope, query, currentUser);
  const now = new Date();
  const summarize = (rows: Ticket[]) =>
    pageIndicators(ctx, rows, query, currentUser, scope, now);
  const wantsOverdue = query.overdue === 'true';
  const page = Math.max(parseInt(query.page ?? '1', 10) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(query.limit ?? '20', 10) || 20, 1),
    100,
  );

  const orderBy = ticketListOrder(query);
  const listInclude = ticketListInclude(
    await ctx.maskAccess.canViewRequesterContact(currentUser),
  );

  if (wantsOverdue) {
    // SLA breach ("Vencidos") depends on `now` and accumulated pause
    // time, so it can't be expressed as a Prisma `where` clause — it's
    // computed the same way ReportsService.getSummary() does: exclude
    // already-closed tickets at the DB level (decorateWithSlaStatus
    // never flags those as BREACHED anyway), fetch the candidate set,
    // then filter + paginate in memory.
    const candidates = await ctx.prisma.ticket.findMany({
      where,
      orderBy,
      include: listInclude,
    });
    const breached = candidates
      .map((t) => decorateWithSlaStatus(t, now))
      .filter(
        (t) =>
          t.responseSlaStatus === 'BREACHED' ||
          t.resolveSlaStatus === 'BREACHED',
      );

    const total = breached.length;
    const start = (page - 1) * limit;
    const overduePage = breached.slice(start, start + limit);

    return {
      data: await summarize(overduePage),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    };
  }

  const [pageTickets, total] = await Promise.all([
    ctx.prisma.ticket.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy,
      include: listInclude,
    }),
    ctx.prisma.ticket.count({ where }),
  ]);

  return {
    data: await summarize(
      pageTickets.map((t) => decorateWithSlaStatus(t, now)),
    ),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    },
  };
}

export async function findTicketColumnValues(
  ctx: TicketOperationContext,
  query: TicketColumnValuesQueryDto,
  currentUser: CurrentUserPayload,
) {
  const rule = columnRule(query.column);
  const where = listWhere(
    await ticketWhereFor(ctx, currentUser),
    query,
    currentUser,
    query.column,
  );
  const overdue = query.overdue === 'true';
  // A consulta não carrega corpo, anexos ou contatos privados. Só vencidos precisam dos campos do SLA.
  const select: Prisma.TicketSelect = { ...rule.select };
  if (overdue)
    Object.assign(select, {
      status: true,
      createdAt: true,
      responseDeadline: true,
      resolveDeadline: true,
      slaAccumulatedPauseTime: true,
      slaPausedAt: true,
    } satisfies Prisma.TicketSelect);
  const rows = await ctx.prisma.ticket.findMany({ where, select });
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (overdue) {
      const ticket = decorateWithSlaStatus(row);
      if (
        ticket.responseSlaStatus !== 'BREACHED' &&
        ticket.resolveSlaStatus !== 'BREACHED'
      )
        continue;
    }
    const value = rule.value(row) ?? '';
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Array.from(counts, ([value, count]) => ({ value, count })).sort(
    (a, b) => a.value.localeCompare(b.value, 'pt-BR'),
  );
}
