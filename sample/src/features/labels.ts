import { RequiresWorkerLabels, StandaloneTask } from '@usex/nestjs-hatchet';
/** Register this provider in the worker module. */
export class Jobs {
  @RequiresWorkerLabels({ region: { value: 'eu' } })
  @StandaloneTask({ name: 'labels' })
  process(input: { id: string }) {
    return input;
  }
}
