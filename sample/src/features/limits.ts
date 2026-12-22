import { RateLimit, StandaloneTask } from '@usex/nestjs-hatchet';
/** Register this provider in the worker module. */
export class Jobs {
  @RateLimit({ key: 'mail', limit: 12, duration: 'MINUTE' })
  @StandaloneTask({ name: 'limits' })
  process(input: { id: string }) {
    return input;
  }
}
