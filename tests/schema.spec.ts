import { ValidateTask, StandaloneTask } from '../lib/index.js';
import { z } from 'zod';
import { setup } from './support/module.js';
import { runTask } from '../lib/testing/index.js';
it('applies both schema boundaries', async () => {
  class Jobs {
    @ValidateTask(z.coerce.number(), z.number().positive())
    @StandaloneTask({ name: 'x' })
    x(n: number) {
      return n;
    }
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  const run = (n: string) => runTask(registry, 'x', 'x', n, {});
  expect(await run('2')).toBe(2);
  await expect(run('-1')).rejects.toThrow();
  await expect(run('bad')).rejects.toThrow();
  await app.close();
});
