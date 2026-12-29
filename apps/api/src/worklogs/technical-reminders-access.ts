import { Prisma, Role } from '@prisma/client';
import { DEFAULT_GROUP_KEY } from '../permission-groups/default-permission-groups';
import { WORKLOG_RULES } from './worklog-access';

const activeStaff: Prisma.UserWhereInput = {
  active: true,
  password: { not: null },
  role: { notIn: [Role.CLIENT, Role.CLIENT_MASTER] },
};

function membership(
  permissionGroup: Prisma.PermissionGroupWhereInput,
): Prisma.UserWhereInput {
  const links = { some: { permissionGroup } };
  return {
    OR: [
      { permissionGroupLinks: links },
      { technicalGroup: { permissionGroupLinks: links } },
    ],
  };
}

const person = {
  id: true,
  name: true,
  role: true,
  organizationId: true,
} as const;
export function reminderConsultant(
  db: Prisma.TransactionClient,
  id: string,
  permissionOnly: boolean,
) {
  const access = permissionOnly
    ? membership({ permissions: { has: WORKLOG_RULES.OPERATE.key } })
    : { role: { in: [...WORKLOG_RULES.OPERATE.roles] } };
  return db.user.findFirst({
    where: { id, ...activeStaff, AND: [access] },
    select: person,
  });
}

export function reminderManagers(
  db: Prisma.TransactionClient,
  deskId: string,
  authorId: string,
  permissionOnly: boolean,
) {
  const assigned = { some: { id: deskId } };
  const profile = permissionOnly
    ? membership({ defaultKey: DEFAULT_GROUP_KEY[Role.AGENT_MASTER] })
    : { role: Role.AGENT_MASTER };
  // Poder consultar todas as mesas não equivale a ser gestor desta mesa.
  return db.user.findMany({
    where: {
      ...activeStaff,
      id: { not: authorId },
      AND: [profile],
      OR: [
        { serviceDesks: assigned },
        { agentGroups: { some: { active: true, serviceDesks: assigned } } },
      ],
    },
    select: person,
    orderBy: { id: 'asc' },
  });
}
