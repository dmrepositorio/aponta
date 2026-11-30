import type { User } from '@prisma/client';

/** `pending` = convite pendente (senha nula); a senha nunca sai da API. */
export type SafeUser = Omit<User, 'password'> & { pending: boolean };

interface GroupSummary {
  id: string;
  name: string;
}

export type UserWithGroups = SafeUser & {
  technicalGroup: GroupSummary | null;
  permissionGroups: GroupSummary[];
  /** Só se o segundo fator está ativo; o segredo e os códigos nunca saem da API (DMTE-551). */
  twoFactorEnabled: boolean;
};

export type UserWithGroupRelations = User & {
  technicalGroup?: GroupSummary | null;
  permissionGroupLinks?: { permissionGroup: GroupSummary }[];
  twoFactor?: { enabled: boolean } | null;
};

export interface PaginatedUsers {
  data: UserWithGroups[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

// Tiflux-parity (DMTE-84, Tarefa 3): a tela de Usuários mostra as colunas
// "Grupos de permissões" e "Grupos de atendentes" — este include resolve
// ambas num único round-trip ao Postgres.
export const USER_GROUPS_INCLUDE = {
  organization: true,
  twoFactor: { select: { enabled: true } },
  technicalGroup: { select: { id: true, name: true } },
  permissionGroupLinks: {
    include: { permissionGroup: { select: { id: true, name: true } } },
  },
} as const;
