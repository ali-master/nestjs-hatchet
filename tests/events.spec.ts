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
it('reports startup errors to every provider instance exactly once', async () => {
  class Listener {
    readonly failures: string[] = [];
    @OnHatchetEvent('worker.error') observe(event: HatchetEvent) {
      this.failures.push(event.name);
    }
  }
  class Jobs {
    @StandaloneTask({ name: 'send' }) send() {}
  }
  const listeners = [new Listener(), new Listener()];
  const { app, client, registry } = await setup(
    [
      Jobs,
      ...listeners.map((useValue, i) => ({
        provide: 'listener' + i,
        useValue,
      })),
    ],
    [{ name: 'main' }],
  );
  await app.init();
  try {
    client.worker.mockRejectedValueOnce(Error('unavailable'));
    await expect(registry.start()).rejects.toThrow('unavailable');
    expect(registry.workerState('main')).toBe('stopped');
    expect(listeners.map((l) => l.failures)).toEqual([['main'], ['main']]);
  } finally {
    await app.close();
  }
});
