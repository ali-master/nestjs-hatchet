import { HatchetHealthIndicator, StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
it('reports idle, ready, paused and stopped workers independently of liveness', async () => {
  class Jobs {
    @StandaloneTask({ name: 'x' }) x() {}
  }
  const { app, client, registry } = await setup([Jobs], [{ name: 'a' }]);
  await app.init();
  const health = app.get(HatchetHealthIndicator);
  const status = async () => (await health.checkWorker('a'))['worker:a'].status;
  expect(await status()).toBe('down');
  await registry.start();
  let paused = false;
  Object.assign(registry.getWorker('a'), { isPaused: async () => paused });
  expect(await status()).toBe('up');
  paused = true;
  expect(await status()).toBe('down');
  Object.assign(client, { workers: { list: () => new Promise(() => {}) } });
  expect((await health.checkConnection(5)).hatchet.status).toBe('down');
  await app.close();
  expect(registry.workerState('a')).toBe('stopped');
  expect(health.liveness().hatchetProcess.status).toBe('up');
});
