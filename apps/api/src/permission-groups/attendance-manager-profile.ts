import { Prisma, Role } from '@prisma/client';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { CurrentUserPayload } from '../tickets/decorators/current-user.decorator';
import { DEFAULT_GROUP_KEY } from './default-permission-groups';

// A revisão de estimativa e a sugestão na fila identificam o mesmo perfil gerencial.
export async function hasAttendanceManagerProfile(
  flags: FeatureFlagsService,
  db: Prisma.TransactionClient,
  user: CurrentUserPayload,
) {
  if (!flags.isRbacPermissionOnly()) return user.role === Role.AGENT_MASTER;
  // A chave do grupo permanece estável caso o nome seja alterado.
  const link = {
    permissionGroup: { defaultKey: DEFAULT_GROUP_KEY[Role.AGENT_MASTER] },
  };
  return !!(await db.user.findFirst({
    where: {
      id: user.id,
      active: true,
      OR: [
        { permissionGroupLinks: { some: link } },
        { technicalGroup: { permissionGroupLinks: { some: link } } },
      ],
    },
    select: { id: true },
  }));
}
