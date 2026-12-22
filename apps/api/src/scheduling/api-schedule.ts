import { ScheduleModule } from '@nestjs/schedule';

export function apiSchedule(_env: NodeJS.ProcessEnv) {
  return ScheduleModule.forRoot();
}
