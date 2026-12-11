import { liveOptions } from './support/live.js';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import {
  HatchetClient,
  StandaloneBatchTask,
  HatchetModule,
  HatchetRegistry,
  Workflow,
  Task,
  DurableTask,
  StandaloneTask,
  type DurableContext,
  type Context,
} from '../lib/index.js';

const suffix = randomUUID().slice(0, 8);
const name = `nestjs-test-${suffix}`;
type Input = { value: number };

/** Exercise the configured engine with unique task names for each test run. */
@Workflow({ name })
class Calculator {
  /** Produce the parent value consumed by the durable step. */
  @Task()
  double({ value }: Input) {
    return { value: value * 2 };
  }

  /** Resume after a durable sleep and increment the parent result. */
  @DurableTask({ parents: ['double'] })
  async addOne(_input: Input, context: DurableContext<Input>) {
    const { value } = await context.parentOutput<Input>('double');
    await context.sleepFor('1s');
    return { value: value + 1 };
  }

  eventValue?: number;

  /** Double each input and keep its original task run ID. */
  @StandaloneBatchTask({
    name: `batch-${suffix}`,
    batch: { maxSize: 2, maxInterval: '1s' },
  })
  batch(inputs: Record<string, Input>) {
    return Object.fromEntries(
      Object.entries(inputs).map(([id, input]) => [
        id,
        { value: input.value * 2 },
      ]),
    );
  }

  /** Expose event delivery to the test through the singleton provider. */
  @StandaloneTask({ name: `event-${suffix}`, on: { event: `test:${suffix}` } })
  onEvent({ value }: Input) {
    this.eventValue = value;
    return { value };
  }

  /** Return the engine-assigned run ID with the original input. */
  @StandaloneTask({ name: `ping-${suffix}` })
  ping({ value }: Input, context: Context<Input>) {
    return { value, id: context.workflowRunId() };
  }
}

it.runIf(process.env.HATCHET_LIVE_TEST === '1')(
  'runs a DAG, a durable sleep and a standalone task on Hatchet',
  async () => {
    const app = await Test.createTestingModule({
      imports: [
        HatchetModule.forRoot({
          ...liveOptions(),
          workers: [{ name, slots: 2, durableSlots: 2 }],
        }),
      ],
      providers: [Calculator],
    }).compile();
    await app.init();
    try {
      const client = app.get(HatchetClient);
      const registry = app.get(HatchetRegistry);
      expect(await registry.getWorkflow(name).run({ value: 3 })).toEqual({
        double: { value: 6 },
        addOne: { value: 7 },
      });
      expect(
        await registry.getWorkflow(`ping-${suffix}`).run({ value: 5 }),
      ).toEqual({
        value: 5,
        id: expect.any(String),
      });
      await client.events.push(`test:${suffix}`, { value: 9 });
      await vi.waitFor(() => expect(app.get(Calculator).eventValue).toBe(9), {
        timeout: 10_000,
      });
      const batch = registry.getWorkflow<Input, Input>(`batch-${suffix}`);
      expect(await batch.run([{ value: 2 }, { value: 3 }])).toEqual([
        { value: 4 },
        { value: 6 },
      ]);

      const ping = registry.getWorkflow(`ping-${suffix}`);
      const scheduled = await ping.schedule(new Date(Date.now() + 3_600_000), {
        value: 1,
      });
      try {
        expect(await client.schedules.get(scheduled)).toBeDefined();
      } finally {
        await client.schedules.delete(scheduled);
      }
      const cron = await ping.cron(`cron-${suffix}`, '0 0 1 1 *', { value: 2 });
      try {
        expect(await client.crons.get(cron)).toBeDefined();
      } finally {
        await client.crons.delete(cron);
      }
    } finally {
      await app.close();
    }
  },
  60_000,
);
