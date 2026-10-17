import { HatchetClient, HatchetModule, Task, Workflow } from '../lib/index.js';
import { runTask } from '../lib/testing/index.js';
import { Formatter, Notifications, Orders } from './fixtures/tasks.js';
import { setup } from './support/module.js';
import { Test } from '@nestjs/testing';

it('builds a DAG in dependency order and executes Nest handlers through real SDK declarations', async () => {
  const { app, registry } = await setup(
    [Formatter, Orders, { provide: 'alias', useExisting: Orders }],
    [{ name: 'primary' }],
  );
  await app.init();
  const definition = registry.getWorkflow('orders').definition;
  expect(definition.on).toEqual({ event: 'order:created' });
  expect(definition.taskDefaults).toEqual({ retries: 3 });
  const [parse, notify] = definition._tasks;
  const [wait] = definition._durableTasks;
  expect(parse).toMatchObject({
    name: 'parse',
    retries: 2,
    executionTimeout: '30s',
  });
  expect(wait.parents?.[0]).toBe(parse);
  expect(notify.parents?.[0]).toBe(wait);
  expect(
    await runTask(registry, 'orders', 'parse', { name: ' nest ' }, {}),
  ).toEqual({ value: 'NEST' });
  await expect(runTask(registry, 'orders', 'parse', {}, {})).rejects.toThrow(
    /forbidden/i,
  );
  const sleepFor = vi.fn();
  await runTask(registry, 'orders', 'wait', {}, { sleepFor });
  expect(sleepFor).toHaveBeenCalledWith('1s');
  expect(
    await runTask(registry, 'orders', 'notify', { a: {}, b: {} }, {}),
  ).toEqual({ a: { sent: true }, b: { sent: true } });
  expect(definition.onFailure).toMatchObject({ fn: expect.any(Function) });
  expect(definition.onSuccess).toMatchObject({ fn: expect.any(Function) });
  await expect(runTask(registry, 'orders', 'missing', {}, {})).rejects.toThrow(
    /Unknown task/,
  );
  await app.close();
});
