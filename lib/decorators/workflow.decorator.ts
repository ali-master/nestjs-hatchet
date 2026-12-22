import type { CreateWorkflowOpts } from '@hatchet-dev/typescript-sdk/v1';
import { SetMetadata } from '@nestjs/common';
import { HATCHET_WORKFLOW } from '../hatchet.constants.js';

export type WorkflowOptions = CreateWorkflowOpts & {
  worker?: string;
  connection?: string;
};

/** Group a provider's decorated steps into a named Hatchet DAG. */
export function Workflow(options: WorkflowOptions): ClassDecorator {
  return SetMetadata(HATCHET_WORKFLOW, options);
}
