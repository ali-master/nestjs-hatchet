import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  type Context,
  type DurableContext,
  HatchetClient,
  HatchetModule,
  HatchetRegistry,
  HatchetResources,
  StandaloneDurableTask,
  StandaloneTask,
} from '../lib/index.js';
import { liveOptions } from './support/live.js';

const name = 'nest-advanced-' + randomUUID().slice(0, 8);
type Input = { value: number };

/** Register isolated tasks that the live engine can compose at runtime. */
class Operations {
  /** Return the attempt recorded by the engine after a transient failure. */
  @StandaloneTask({
    name: name + '-retry',
    retries: 1,
    executionTimeout: '20s',
  })
  retry(input: Input, ctx: Context<Input>) {
    if (!ctx.retryCount()) throw new Error('Expected first-attempt failure');
    return { value: input.value, attempt: ctx.retryCount() };
  }

  /** Return an independently callable child result. */
  @StandaloneTask({ name: name + '-double' })
  double(input: Input) {
    return { value: input.value * 2 };
  }

  /** Exercise child scheduling through the native durable context. */
  @StandaloneDurableTask({ name: name + '-parent' })
  async parent(input: Input, ctx: DurableContext<Input>) {
    const outputs = await ctx.runChild<Input, Record<string, Input>>(
      name + '-double',
      input,
    );
    return outputs[name + '-double'];
  }

  /** Expose a second standalone action for runtime DAG composition. */
  @StandaloneTask({ name: name + '-increment' })
  increment(input: Input) {
    return { value: input.value + 1 };
  }
}

describe.runIf(process.env.HATCHET_LIVE_TEST === '1')(
  'advanced engine features',
  () => {
    let app: TestingModule;
    let registry: HatchetRegistry;
    let client: HatchetClient;
    beforeAll(async () => {
      app = await Test.createTestingModule({
        imports: [
          HatchetModule.forRoot({
            ...liveOptions(),
            workers: [{ name, slots: 5, durableSlots: 2 }],
          }),
        ],
        providers: [Operations],
      })
        .setLogger({
          log() {},
          warn() {},
          error() {},
        })
        .compile();
      await app.init();
      registry = app.get(HatchetRegistry);
      client = app.get(HatchetClient);
    }, 60000);
    afterAll(async () => {
      await app?.close();
    });

    it('reads the tenant and executes a child run', async () => {
      expect((await client.tenant.get()).metadata.id).toBe(client.tenantId);
      expect(
        await registry.getTask(name + '-parent').run({ value: 4 }),
      ).toEqual({ value: 8 });
    }, 60000);

    it.runIf(
      !!process.env.HATCHET_LABS_SESSION &&
        process.env.HATCHET_TEST_CLOUD !== '1',
    )('manages a scoped event filter', async () => {
      const { workflows, filters } = app.get(HatchetResources);
      const workflowId = await workflows.getWorkflowIdFromName(
        name + '-double',
      );
      const filter = await filters.create({
        workflowId,
        scope: name,
        expression: 'input.value > 0',
      });
      const id = filter.metadata.id;
      try {
        expect((await filters.get(id)).scope).toBe(name);
        expect(
          (await filters.update(id, { expression: 'input.value > 1' }))
            .expression,
        ).toBe('input.value > 1');
      } finally {
        await filters.delete(id);
      }
    });

    it('retries once and exposes attempt metadata', async () => {
      expect(await registry.getTask(name + '-retry').run({ value: 2 })).toEqual(
        { value: 2, attempt: 1 },
      );
    }, 60000);

    it.runIf(process.env.HATCHET_DYNAMIC_DAG_TEST === '1')(
      'composes standalone declarations into a dynamic DAG',
      async () => {
        const first = registry.getTask<Input, Input>(name + '-double');
        const second = registry.getTask<Input, Input>(name + '-increment');
        const dag = await client
          .dynamicDag<Input>({
            name: name + '-dag',
            tasks: [{ task: first }, { task: second, parents: [first] }],
          })
          .create();
        const result = await dag.run({ value: 3 });
        expect(dag.getTaskOutput(result, first)).toEqual({ value: 6 });
        expect(dag.getTaskOutput(result, second)).toEqual({ value: 4 });
      },
      60000,
    );
  },
);
