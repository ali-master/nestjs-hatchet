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

it('isolates scoped dependencies per invocation and supports standalone durable and batch tasks', async () => {
  const { app, registry } = await setup(
    [Notifications],
    [{ name: 'secondary' }],
  );
  await app.init();
  const results = await Promise.all(
    [1, 2].map((n) => runTask(registry, 'send', 'send', { n }, { id: n })),
  );
  expect(results).toEqual(
    [1, 2].map((n) => ({ input: { n }, context: { id: n }, calls: 1 })),
  );
  expect(await runTask(registry, 'retry-send', 'retry-send', {}, {})).toEqual({
    ok: true,
  });
  expect(
    await runTask(registry, 'multi-send', 'multi-send', { a: {} }, {}),
  ).toEqual({ a: {} });
  await app.close();
});

it.each([
  ['missing', 'b', /unknown parent/],
  ['b', 'b', /circular dependency/],
  ['a', 'a', /duplicate task/],
] as const)('rejects invalid graph %s %s', async (parent, name, reason) => {
  /** Construct invalid dependency graphs from parameterized task names. */
  @Workflow({ name: 'invalid' })
  class Invalid {
    /** Reference the parent supplied by the test case. */
    @Task({ parents: [parent] }) a() {}
    /** Point the second step back to the first. */
    @Task({ name, parents: ['a'] }) other() {}
  }
  const { app } = await setup([Invalid]);
  await expect(app.init()).rejects.toThrow(reason);
});

it('errors when a step lacks a workflow', async () => {
  /** Exercise discovery of a step outside a workflow. */
  class Missing {
    /** Declare a DAG step on an undecorated provider. */
    @Task() task() {}
  }
  const { app } = await setup([Missing]);
  await expect(app.init()).rejects.toThrow(/requires @Workflow/);
});

it('uses a supplied client without reading environment credentials', async () => {
  const client = Object.create(HatchetClient.prototype) as HatchetClient;
  const app = await Test.createTestingModule({
    imports: [HatchetModule.forRoot({ client })],
  }).compile();
  await app.init();
  expect(app.get(HatchetClient)).toBe(client);
  await app.close();
});

it('rejects conflicting decorators on a single method', () => {
  expect(() => {
    /** Exercise conflicting handler metadata. */
    @Workflow({ name: 'duplicate' })
    class Duplicate {
      /** Assign the same role twice to trigger decorator validation. */
      @Task() @Task() step() {}
    }
    return Duplicate;
  }).toThrow(/Multiple Hatchet decorators/);
});
