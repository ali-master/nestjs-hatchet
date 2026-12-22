import { Test } from '@nestjs/testing';
import {
  HatchetModule,
  HatchetClient,
  Workflow,
  InjectTask,
  InjectWorkflow,
  StandaloneTask,
  type TaskRef,
  type WorkflowRef,
} from '../lib/index.js';
import { createTestClient } from '../lib/testing/index.js';
it('routes typed references without local workers', async () => {
  @Workflow({ name: 'dag' })
  class Dag {
    charge(input: { order: string }) {
      return input;
    }
  }
  class Jobs {
    @StandaloneTask({ name: 'pay' }) pay(input: { id: number }) {
      return input;
    }
  }
  class Api {
    constructor(
      @InjectWorkflow(Dag) readonly dag: WorkflowRef<Dag>,
      @InjectTask(Jobs.prototype.pay) readonly task: TaskRef<Jobs['pay']>,
    ) {}
  }
  const client = {
    ...createTestClient(),
    run: vi.fn(),
    runNoWait: vi
      .fn()
      .mockResolvedValueOnce({ output: Promise.resolve({ id: 1 }) }),
  };
  const app = await Test.createTestingModule({
    imports: [
      HatchetModule.forRoot({
        client: client as unknown as HatchetClient,
        refs: [Dag, Jobs.prototype.pay],
      }),
    ],
    providers: [Api],
  }).compile();
  const api = app.get(Api);
  expect(await api.task.run({ id: 1 })).toEqual({ id: 1 });
  expect(await client.runNoWait.mock.results[0].value).toHaveProperty(
    '_standaloneTaskName',
    'pay',
  );
  const ref = await api.dag.runNoWait({ order: 'abc' });
  expectTypeOf<typeof ref.result>().returns.resolves.toEqualTypeOf<{
    charge: { order: string };
  }>();
  expect(client.runNoWait).toHaveBeenCalledWith('pay', { id: 1 }, undefined);
  expect(client.runNoWait).toHaveBeenCalledWith(
    'dag',
    { order: 'abc' },
    undefined,
  );
  expectTypeOf(api.task.run).parameter(0).toEqualTypeOf<{ id: number }>();
  await app.close();
});
