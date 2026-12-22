import { Idempotent, StandaloneTask } from '@usex/nestjs-hatchet';
/** Register this provider in the worker module. */
export class Jobs {
  @Idempotent({ strategy: 'ttl', expression: 'input.id', ttlMs: 60000 })
  @StandaloneTask({ name: 'idempotency' })
  process(input: { id: string }) {
    return input;
  }
}
