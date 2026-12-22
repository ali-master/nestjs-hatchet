import { Retry, StandaloneTask } from '@usex/nestjs-hatchet';
/** Register this provider in the worker module. */
export class Jobs {
  @Retry(3, { factor: 2, maxSeconds: 30 })
  @StandaloneTask({ name: 'retry' })
  process(input: { id: string }) {
    return input;
  }
}
