import { Prisma } from '@prisma/client';
import { escapeLikePattern } from '../common/escape-like-pattern';
import { UserQueryDto } from './dto/user-query.dto';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// Tiflux-parity (DMTE-84, Tarefa 3): mantém retrocompatibilidade com os
// chamadores existentes (TicketForm.tsx, OrganizationsPage.tsx) que fazem
// GET /users sem nenhum query param e esperam um array simples — só muda
// para o envelope paginado `{ data, meta }` (mesmo formato já usado pelo
// Vault) quando o chamador passa página/busca/filtro explicitamente.
export function hasUserListParams(query: UserQueryDto): boolean {
  return Boolean(
    query.page ||
    query.pageSize ||
    query.q ||
    query.technicalGroupId ||
    query.permissionGroupId ||
    query.roles ||
    query.status,
  );
}

export function buildUserListWhere(query: UserQueryDto): Prisma.UserWhereInput {
  const where: Prisma.UserWhereInput = {};
  if (query.q) {
    where.OR = [
      { name: { contains: escapeLikePattern(query.q), mode: 'insensitive' } },
      {
        email: { contains: escapeLikePattern(query.q), mode: 'insensitive' },
      },
    ];
  }
  if (query.technicalGroupId) {
    where.technicalGroupId = query.technicalGroupId;
  }
  if (query.permissionGroupId) {
    where.permissionGroupLinks = {
      some: { permissionGroupId: query.permissionGroupId },
    };
  }
  if (query.roles?.length) {
    where.role = { in: query.roles };
  }
  // Convite pendente é derivado (senha nula, ainda ativo); sem coluna de status.
  if (query.status === 'ACTIVE')
    Object.assign(where, { active: true, password: { not: null } });
  if (query.status === 'INACTIVE') where.active = false;
  if (query.status === 'PENDING')
    Object.assign(where, { active: true, password: null });
  return where;
}

export function resolveUserPage(query: UserQueryDto): {
  page: number;
  pageSize: number;
} {
  const page = Math.max(parseInt(query.page ?? '1', 10) || 1, 1);
  const pageSize = Math.min(
    Math.max(
      parseInt(query.pageSize ?? String(DEFAULT_PAGE_SIZE), 10) ||
        DEFAULT_PAGE_SIZE,
      1,
    ),
    MAX_PAGE_SIZE,
  );
  return { page, pageSize };
}
