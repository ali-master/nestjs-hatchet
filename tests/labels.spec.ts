import { RequiresWorkerLabels, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('applies labels to native declarations', async () => {
  class Jobs {
    @StandaloneTask({ name: 'job' })
    @RequiresWorkerLabels({ region: { value: 'eu' } })
    process() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('job').definition._tasks[0]).toMatchObject({
    desiredWorkerLabels: { region: { value: 'eu', required: true } },
  });
  await app.close();
});
