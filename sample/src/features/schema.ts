import { ValidateTask, StandaloneTask } from '@usex/nestjs-hatchet';
import { z } from 'zod';
const order = z.object({ id: z.string().min(1) });
export class Check {
  @ValidateTask(order, order) @StandaloneTask({ name: 'check' }) check(
    input: z.infer<typeof order>,
  ) {
    return input;
  }
}
