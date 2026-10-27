import { Formatter, Orders, Notifications } from './fixtures/tasks.js';
import { fakeWorker, setup } from './support/module.js';
import { createTestClient } from '../lib/testing/index.js';
import { StandaloneTask } from '../lib/index.js';

const providers = [Formatter, Orders, Notifications];
const workers = [
  { name: 'primary', slots: 3, readyTimeoutMs: 100 },
  { name: 'secondary', durableSlots: 2 },
];

it('routes declarations, waits for readiness, and starts and closes each worker once', async () => {
  const { app, registry, client } = await setup(providers, workers);
  const a = fakeWorker();
  const b = fakeWorker();
  client.worker.mockResolvedValueOnce(a).mockResolvedValueOnce(b);
  await app.init();
  expect(client.worker).not.toHaveBeenCalled();
  await Promise.all([registry.start(), registry.start()]);
  expect(client.worker).toHaveBeenCalledTimes(2);
  expect(client.worker).toHaveBeenCalledWith('primary', {
    slots: 3,
    workflows: [registry.getWorkflow('orders')],
    handleKill: false,
  });
  expect(client.worker).toHaveBeenCalledWith('secondary', {
    durableSlots: 2,
    workflows: ['send', 'retry-send', 'multi-send'].map((name) =>
      registry.getWorkflow(name),
    ),
    handleKill: false,
  });
  expect(a.waitUntilReady).toHaveBeenCalledWith(100);
  expect(registry.getWorker('secondary')).toBe(b);
  await registry.stop();
  await app.close();
  expect(a.stop).toHaveBeenCalledTimes(1);
  expect(b.stop).toHaveBeenCalledTimes(1);
  expect(() => registry.getWorker('primary')).toThrow(/not running/);
});

it.each(['start', 'waitUntilReady'] as const)(
  'rolls back both workers when the second fails at %s',
  async (method) => {
    const { app, client } = await setup(providers, workers, true);
    const a = fakeWorker();
    const b = fakeWorker();
    b[method].mockRejectedValueOnce(new Error('offline'));
    client.worker.mockResolvedValueOnce(a).mockResolvedValueOnce(b);
    await expect(app.init()).rejects.toThrow('offline');
    expect(a.stop).toHaveBeenCalledTimes(1);
    expect(b.stop).toHaveBeenCalledTimes(1);
  },
);

it('stops remaining workers when a shutdown fails', async () => {
  const { app, client, registry } = await setup(providers, workers, true);
  const a = fakeWorker();
  const b = fakeWorker();
  a.stop.mockRejectedValueOnce(new Error('failed'));
  client.worker.mockResolvedValueOnce(a).mockResolvedValueOnce(b);
  await app.init();
  await expect(registry.stop()).rejects.toThrow(AggregateError);
  expect(b.stop).toHaveBeenCalledOnce();
});

it('accepts native workflows and rejects duplicate workflow names', async () => {
  const task = createTestClient().task({ name: 'native', fn: () => ({}) });
  const { app, registry } = await setup(
    [],
    [{ name: 'native', workflows: [task] }],
  );
  await app.init();
  expect(registry.getWorkflow('native')).toBe(task);
  await app.close();
  const duplicate = await setup([], [{ name: 'dup', workflows: [task, task] }]);
  await expect(duplicate.app.init()).rejects.toThrow(/duplicate workflow/);
});

it('validates assignments before creating a worker', async () => {
  /** Exercise worker selection when several workers are available. */
  class Ambiguous {
    /** Leave the worker unspecified to trigger assignment validation. */
    @StandaloneTask({ name: 'unassigned' }) task() {}
  }
  const { app, client } = await setup([Ambiguous], workers, true);
  await expect(app.init()).rejects.toThrow(/Specify a worker/);
  expect(client.worker).not.toHaveBeenCalled();
  const unknown = await setup([Notifications], [{ name: 'primary' }]);
  await expect(unknown.app.init()).rejects.toThrow(/Unknown worker/);
});
