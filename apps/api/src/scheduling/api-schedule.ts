import { ScheduleModule } from '@nestjs/schedule';

export function apiSchedule(env: NodeJS.ProcessEnv) {
  // As duas versões HTTP podem coexistir. Só o serviço api executa as tarefas.
  const enabled = env['APONTA_HTTP_ONLY'] !== 'true';
  return ScheduleModule.forRoot({
    cronJobs: enabled,
    intervals: enabled,
    timeouts: enabled,
  });
}
