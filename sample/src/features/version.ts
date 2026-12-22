import { WorkflowVersion, StandaloneTask } from '@usex/nestjs-hatchet';
/** Register this provider in the worker module. */
export class Jobs {
  @WorkflowVersion('v2')
  @StandaloneTask({ name: 'version' })
  process(input: { id: string }) {
    return input;
  }
}
