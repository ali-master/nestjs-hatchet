import { inspect } from '../lib/cli/inspect.js';
import { Task, Workflow } from '../lib/index.js';
it('reports worker placement and validates missing dependencies offline', async () => {
  @Workflow({ name: 'bill' })
  class Bill {
    @Task() debit() {}
    @Task({ parents: ['debit'] }) mail() {}
  }
  const [flow] = await inspect({
    providers: [Bill],
    workers: [{ name: 'billing' }],
  });
  expect(flow.worker).toBe('billing');
  expect(flow.steps[1].parents).toEqual(['debit']);
  @Workflow({ name: 'bad' })
  class Bad {
    @Task({ parents: ['missing'] }) step() {}
  }
  await expect(inspect({ providers: [Bad] })).rejects.toThrow('unknown parent');
});
