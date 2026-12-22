import { BadRequestException } from '@nestjs/common';
import {
  Prisma,
  Ticket,
  TicketPriority,
  TicketSource,
  TicketStatus,
} from '@prisma/client';

function invalid(): never {
  throw new BadRequestException('Filtros de coluna inválidos.');
}

function enumValues<T extends string>(values: string[], allowed: T[]): T[] {
  const valid = values.filter((value): value is T =>
    allowed.some((item) => item === value),
  );
  if (valid.length !== values.length) invalid();
  return valid;
}

function nullable(
  values: string[],
  match: Prisma.TicketWhereInput,
  absent: Prisma.TicketWhereInput,
): Prisma.TicketWhereInput {
  return values.includes('') ? { OR: [match, absent] } : match;
}

type NamedValue = { name: string };
type ColumnRow = Partial<
  Pick<
    Ticket,
    'protocol' | 'title' | 'status' | 'source' | 'priority' | 'resourceGroup'
  >
> & {
  requester?: {
    name?: string;
    email?: string;
    organization?: NamedValue | null;
  };
  agent?: NamedValue | null;
  stage?: NamedValue | null;
  serviceDesk?: NamedValue & { displayName: string | null };
};

type ColumnRule = {
  select: Prisma.TicketSelect;
  where: (values: string[]) => Prisma.TicketWhereInput;
  value: (row: ColumnRow) => string | null | undefined;
};

const columns = {
  number: {
    select: { protocol: true },
    where: (values) => ({ protocol: { in: values } }),
    value: (row) => row.protocol,
  },
  title: {
    select: { title: true },
    where: (values) => ({ title: { in: values } }),
    value: (row) => row.title,
  },
  client: {
    select: {
      requester: { select: { organization: { select: { name: true } } } },
    },
    where: (values) =>
      nullable(
        values,
        { requester: { organization: { name: { in: values } } } },
        { requester: { organization: null } },
      ),
    value: (row) => row.requester?.organization?.name,
  },
  origin: {
    select: { source: true },
    where: (values) => ({
      source: { in: enumValues(values, Object.values(TicketSource)) },
    }),
    value: (row) => row.source,
  },
  priority: {
    select: { priority: true },
    where: (values) => ({
      priority: { in: enumValues(values, Object.values(TicketPriority)) },
    }),
    value: (row) => row.priority,
  },
  status: {
    select: { status: true },
    where: (values) => ({
      status: { in: enumValues(values, Object.values(TicketStatus)) },
    }),
    value: (row) => row.status,
  },
  stage: {
    select: { stage: { select: { name: true } } },
    where: (values) =>
      nullable(values, { stage: { name: { in: values } } }, { stage: null }),
    value: (row) => row.stage?.name,
  },
  serviceDesk: {
    select: { serviceDesk: { select: { displayName: true, name: true } } },
    where: (values) => ({
      serviceDesk: {
        OR: [
          { displayName: { in: values } },
          { displayName: null, name: { in: values } },
        ],
      },
    }),
    value: (row) => row.serviceDesk?.displayName ?? row.serviceDesk?.name,
  },
  resourceGroup: {
    select: { resourceGroup: true },
    where: (values) =>
      nullable(
        values,
        { resourceGroup: { in: values } },
        { resourceGroup: null },
      ),
    value: (row) => row.resourceGroup,
  },
  agent: {
    select: { agent: { select: { name: true } } },
    where: (values) =>
      nullable(values, { agent: { name: { in: values } } }, { agent: null }),
    value: (row) => row.agent?.name,
  },
  requester: {
    select: { requester: { select: { name: true } } },
    where: (values) => ({ requester: { name: { in: values } } }),
    value: (row) => row.requester?.name,
  },
  requesterEmail: {
    select: { requester: { select: { email: true } } },
    where: (values) => ({ requester: { email: { in: values } } }),
    value: (row) => row.requester?.email,
  },
} satisfies Record<string, ColumnRule>;

export const TICKET_FILTER_COLUMNS = Object.keys(columns);

export function columnRule(key: string): ColumnRule {
  if (!TICKET_FILTER_COLUMNS.includes(key)) invalid();
  return columns[key as keyof typeof columns];
}

export function columnConditions(raw?: string, omit?: string) {
  if (raw === undefined) return [];
  if (typeof raw !== 'string' || raw.length > 4000) invalid();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    invalid();
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) invalid();
  const conditions: Prisma.TicketWhereInput[] = [];
  for (const [key, values] of Object.entries(parsed)) {
    if (
      !Array.isArray(values) ||
      !values.length ||
      values.length > 100 ||
      !values.every(
        (value) => typeof value === 'string' && !value.includes('\0'),
      )
    )
      invalid();
    // Validar inclusive a própria coluna antes de omiti-la da consulta de opções.
    const condition = columnRule(key).where(values);
    if (key !== omit) conditions.push(condition);
  }
  return conditions;
}
