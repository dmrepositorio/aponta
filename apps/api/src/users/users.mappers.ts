import type { User } from '@prisma/client';
import type {
  SafeUser,
  UserWithGroupRelations,
  UserWithGroups,
} from './users.types';

export function toSafeUser(user: User): SafeUser {
  const rest = {
    ...user,
    pending: user.password == null,
  } as Partial<User> & { pending: boolean };
  delete rest.password;
  return rest as SafeUser;
}

export function toUserWithGroups(user: UserWithGroupRelations): UserWithGroups {
  const safe = toSafeUser(user) as SafeUser & {
    permissionGroupLinks?: unknown;
    twoFactor?: unknown;
  };
  delete safe.permissionGroupLinks;
  delete safe.twoFactor;

  return {
    ...safe,
    technicalGroup: user.technicalGroup ?? null,
    permissionGroups: (user.permissionGroupLinks ?? []).map(
      (link) => link.permissionGroup,
    ),
    twoFactorEnabled: user.twoFactor?.enabled === true,
  };
}
