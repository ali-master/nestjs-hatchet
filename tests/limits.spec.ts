import { RateLimit, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('applies limits to native declarations', async () => {
  class Jobs {
    @StandaloneTask({ name: 'job' })
    @RateLimit({ key: 'mail', limit: 12, duration: 'MINUTE' })
    process() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('job').definition._tasks[0]).toMatchObject({
    rateLimits: [{ staticKey: 'mail', units: 1 }],
  });
  await app.close();
});
it('provisions static keys and leaves dynamic limits inline', async () => {
  class Tasks {
    @RateLimit({ key: 'mail', limit: 12, duration: 'MINUTE' })
    @StandaloneTask({ name: 'one' })
    one() {}
    @RateLimit({ dynamicKey: 'input.id', limit: 3, duration: 'SECOND' })
    @StandaloneTask({ name: 'two' })
    two() {}
  }
  const { client, app, registry } = await setup(
    [Tasks],
    [{ name: 'main' }],
    true,
  );
  const upsert = vi.fn();
  Object.assign(client, { ratelimits: { upsert } });
  await app.init();
  expect(upsert).toHaveBeenCalledWith({ key: 'mail', limit: 12, duration: 1 });
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(registry.getTask('two').definition._tasks[0]).toMatchObject({
    rateLimits: [{ dynamicKey: 'input.id', limit: 3, units: 1, duration: 0 }],
  });
  await app.close();
});
