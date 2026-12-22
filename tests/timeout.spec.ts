import { Timeout, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('applies timeout to native declarations', async () => {
  class Jobs {
    @StandaloneTask({ name: 'job' }) @Timeout('20s', '2m') process() {}
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  expect(registry.getTask('job').definition._tasks[0]).toMatchObject({
    executionTimeout: '20s',
    scheduleTimeout: '2m',
  });
  await app.close();
});
