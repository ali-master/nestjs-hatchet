import { Cron, Every } from '../lib/index.js';
import { setup } from './support/module.js';
it('registers deterministic schedules and rejects uneven intervals', async () => {
  class Jobs {
    @Cron('0 8 * * *', { timezone: 'Asia/Tehran' }) report() {}
    @Every('30m') sync() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('report').definition.on).toEqual({
    cron: 'CRON_TZ=Asia/Tehran 0 8 * * *',
  });
  expect(registry.getTask('sync').definition.on).toEqual({
    cron: '*/30 * * * *',
  });
  expect(() => Every('7m')).toThrow();
  await app.close();
});
