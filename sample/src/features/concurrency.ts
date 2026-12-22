import { Concurrency, StandaloneTask } from '@usex/nestjs-hatchet';
/** Register this provider in the worker module. */
export class Jobs {
  @Concurrency({ expression: 'input.id', maxRuns: 2 })
  @StandaloneTask({ name: 'concurrency' })
  process(input: { id: string }) {
    return input;
  }
}
