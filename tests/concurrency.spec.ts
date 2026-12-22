import { Concurrency, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('applies concurrency to native declarations', async () => {
  class Jobs {
    @StandaloneTask({ name: 'job' })
    @Concurrency({ expression: 'input.id', maxRuns: 2 })
    process() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('job').definition._tasks[0]).toMatchObject({
    concurrency: { expression: 'input.id', maxRuns: 2 },
  });
  await app.close();
});
