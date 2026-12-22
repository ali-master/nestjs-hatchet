import {
  StandaloneTask,
  OnHatchetEvent,
  type HatchetEvent,
} from '../lib/index.js';
import { setup } from './support/module.js';
import { runTask } from '../lib/testing/index.js';
it('reports retries, failed attempts, success and drain in order', async () => {
  const log: string[] = [];
  class Jobs {
    @OnHatchetEvent() watch(e: HatchetEvent) {
      log.push(e.kind);
    }
    @StandaloneTask({ name: 'send' }) send(ok: boolean) {
      if (!ok) throw Error('offline');
      return ok;
    }
  }
  const { app, registry } = await setup([Jobs], [{ name: 'main' }], true);
  await app.init();
  await expect(runTask(registry, 'send', 'send', false, {})).rejects.toThrow(
    'offline',
  );
  expect(
    await runTask(registry, 'send', 'send', true, { retryCount: () => 1 }),
  ).toBe(true);
  await app.close();
  expect(log).toEqual([
    'worker.ready',
    'task.started',
    'task.failed',
    'task.retry',
    'task.started',
    'task.completed',
    'worker.draining',
    'worker.shutdown',
  ]);
});
