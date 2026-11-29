import {
  createHandler,
  type HandlerOptions,
  hatchet,
  type ServerlessHandler,
} from '@hatchet-dev/serverless';
import type { BaseWorkflowDeclaration } from '@hatchet-dev/typescript-sdk/v1';
import { Injectable } from '@nestjs/common';
import { HatchetExplorer } from '../services/hatchet-explorer.service.js';

type Declaration = BaseWorkflowDeclaration<any, any>;
export type HatchetHandlerOptions = Omit<HandlerOptions, 'workflows'> & {
  workflows: readonly string[];
};

/** Build signed endpoints from explicitly selected Nest handlers without starting a worker. */
@Injectable()
export class HatchetServerless {
  constructor(private readonly explorer: HatchetExplorer) {}

  /** Resolve the exact set advertised to the operator, including native feature definitions. */
  select(names: readonly string[]): Declaration[] {
    const requested = new Set(names);
    if (
      !names.length ||
      requested.size !== names.length ||
      names.some((name) => !name.trim())
    )
      throw new Error('Provide unique, non-empty serverless workflow names');
    const selected = new Map<string, Declaration>();
    for (const { workflow } of this.explorer.discover(hatchet)) {
      if (!requested.has(workflow.name)) continue;
      if (selected.has(workflow.name))
        throw new Error(`Duplicate serverless workflow "${workflow.name}"`);
      // The operator would otherwise deliver individual inputs to a batch handler.
      if (workflow.definition._tasks.some((task) => task.batch))
        throw new Error(
          `Serverless does not support batch workflow "${workflow.name}"`,
        );
      selected.set(workflow.name, workflow);
    }
    return names.map((name) => {
      const workflow = selected.get(name);
      if (!workflow) throw new Error(`Unknown serverless workflow "${name}"`);
      return workflow;
    });
  }

  /** Create a Fetch handler once per runtime so SDK replay protection spans requests. */
  handler({ workflows, ...options }: HatchetHandlerOptions): ServerlessHandler {
    return createHandler({ ...options, workflows: this.select(workflows) });
  }
}
