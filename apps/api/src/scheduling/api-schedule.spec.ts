import { Cron, Interval, SchedulerRegistry, Timeout } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { apiSchedule } from './api-schedule';

class ScheduleProbe {
  @Cron('0 0 * * *', { name: 'cron' })
  daily() {}

  @Interval('interval', 60_000)
  periodic() {}

  @Timeout('timeout', 60_000)
  once() {}
}

describe('agendamentos da API', () => {
  it.each([
    [{}, true],
    [{ APONTA_HTTP_ONLY: 'false' }, true],
    [{ APONTA_HTTP_ONLY: 'true' }, false],
  ] as const)('configuração %j registra tarefas = %s', async (env, enabled) => {
    const app = await Test.createTestingModule({
      imports: [apiSchedule(env)],
      providers: [ScheduleProbe],
    }).compile();
    try {
      await app.init();
      const registry = app.get(SchedulerRegistry);
      expect([...registry.getCronJobs().keys()]).toEqual(
        enabled ? ['cron'] : [],
      );
      expect(registry.getIntervals()).toEqual(enabled ? ['interval'] : []);
      expect(registry.getTimeouts()).toEqual(enabled ? ['timeout'] : []);
    } finally {
      await app.close();
    }
  });
});
