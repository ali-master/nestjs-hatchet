import { Retry, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('applies retry to native declarations', async () => {
  class Jobs {
    @StandaloneTask({ name: 'job' })
    @Retry(3, { factor: 2, maxSeconds: 30 })
    process() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('job').definition._tasks[0]).toMatchObject({
    retries: 3,
    backoff: { factor: 2, maxSeconds: 30 },
  });
  await app.close();
});
it('rejects invalid counts', () => expect(() => Retry(-1)).toThrow());
