import { Idempotent, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('applies idempotency to native declarations', async () => {
  class Jobs {
    @StandaloneTask({ name: 'job' })
    @Idempotent({ strategy: 'ttl', expression: 'input.id', ttlMs: 60000 })
    process() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('job').definition._tasks[0]).toMatchObject({
    idempotency: { strategy: 'ttl', expression: 'input.id', ttlMs: 60000 },
  });
  await app.close();
});
