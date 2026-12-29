// Executa o mesmo serviço do cron, sem expor uma rota para forçar avisos.
import { PrismaService } from '../apps/api/src/prisma/prisma.service';
import { PermissionsService } from '../apps/api/src/permissions/permissions.service';
import { FeatureFlagsService } from '../apps/api/src/feature-flags/feature-flags.service';
import { FEATURE_FLAGS } from '../apps/api/src/feature-flags/feature-flags';
import { DeskAccess } from '../apps/api/src/service-desks/desk-access';
import { ScopeAccess } from '../apps/api/src/core/security/scope-access';
import { NotificationsService } from '../apps/api/src/notifications/notifications.service';
import { TechnicalRemindersService } from '../apps/api/src/worklogs/technical-reminders.service';

async function run() {
  const connection = process.env['DATABASE_URL'];
  if (
    process.env['E2E_TESTING'] !== 'true' ||
    !connection ||
    new URL(connection).hostname !== '127.0.0.1'
  )
    throw new Error('Requer ambiente E2E isolado');
  const db = new PrismaService();
  try {
    const flags = new FeatureFlagsService(FEATURE_FLAGS, process.env);
    const permissions = new PermissionsService(db);
    const reminders = new TechnicalRemindersService(
      db,
      flags,
      new NotificationsService(db, flags),
      new ScopeAccess(flags, permissions),
      new DeskAccess(flags, permissions),
    );
    const at = new Date(process.argv[2]);
    await Promise.all([reminders.run(at), reminders.run(at)]);
    await reminders.run(at);
  } finally {
    await db.$disconnect();
  }
}
void run();
