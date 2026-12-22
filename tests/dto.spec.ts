import { UsePipes, ValidationPipe } from '@nestjs/common';
import { IsInt } from 'class-validator';
import { StandaloneTask } from '../lib/index.js';
import { setup } from './support/module.js';
import { runTask } from '../lib/testing/index.js';
class Line {
  @IsInt() quantity!: number;
}
it('transforms DTOs and rejects invalid input', async () => {
  class Jobs {
    @UsePipes(new ValidationPipe({ transform: true }))
    @StandaloneTask({ name: 'add' })
    add(line: Line) {
      return line instanceof Line;
    }
  }
  const { app, registry } = await setup([Jobs]);
  await app.init();
  const run = (quantity: unknown) =>
    runTask(registry, 'add', 'add', { quantity }, {});
  expect(await run(1)).toBe(true);
  await expect(run('x')).rejects.toThrow();
  await app.close();
});
