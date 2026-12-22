import { Timeout, StandaloneTask } from '@usex/nestjs-hatchet';
/** Register this provider in the worker module. */
export class Jobs {
  @Timeout('20s', '2m')
  @StandaloneTask({ name: 'timeout' })
  process(input: { id: string }) {
    return input;
  }
}
