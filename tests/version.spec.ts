import { WorkflowVersion, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('applies version to native declarations', async () => {
  class Jobs {
    @StandaloneTask({ name: 'job' }) @WorkflowVersion('v2') process() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('job').definition._tasks[0]).toMatchObject({
    version: 'v2',
  });
  await app.close();
});
