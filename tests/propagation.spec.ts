import { Injectable } from '@nestjs/common';
import { HatchetExecutionContext, StandaloneTask } from '../lib/index.js';
import { runTask } from '../lib/testing/index.js';
import { setup } from './support/module.js';
it('isolates overlapping calls and forwards only selected keys', async () => {
  @Injectable()
  class Tasks {
    constructor(private readonly ctx: HatchetExecutionContext) {}
    @StandaloneTask({ name: 'trace' }) async trace() {
      await Promise.resolve();
      return [this.ctx.runId, this.ctx.options()];
    }
  }
  const { app, registry } = await setup([Tasks]);
  await app.init();
  const run = (id: string) =>
    runTask(
      registry,
      'trace',
      'trace',
      {},
      {
        workflowRunId: () => id,
        additionalMetadata: () => ({ tenantId: id, password: 'secret' }),
      },
    );
  expect(await Promise.all([run('a'), run('b')])).toEqual(
    ['a', 'b'].map((id) => [id, { additionalMetadata: { tenantId: id } }]),
  );
  expect(app.get(HatchetExecutionContext).runId).toBeUndefined();
  await app.close();
});
