import type { Declarations } from '@hatchet-dev/typescript-sdk/edge';
import type {
  CreateWorkflowDurableTaskOpts,
  CreateWorkflowOpts,
  CreateWorkflowTaskOpts,
} from '@hatchet-dev/typescript-sdk/v1';
import type { TaskMetadata } from '../decorators/task.decorator.js';

export type Handler = TaskMetadata & {
  method: string;
  fn: (...args: unknown[]) => Promise<any>;
};
type Step = Extract<Handler, { kind: 'task' | 'batchTask' | 'durableTask' }>;
type Declaration = CreateWorkflowTaskOpts | CreateWorkflowDurableTaskOpts;

/** Build an SDK workflow from named steps and optional completion hooks. */
export function buildWorkflow(
  client: Declarations,
  options: CreateWorkflowOpts,
  handlers: Handler[],
) {
  const workflow = client.workflow(options);
  const steps = new Map<string, Step>();
  for (const handler of handlers) {
    switch (handler.kind) {
      case 'onSuccess':
      case 'onFailure':
        if (workflow.definition[handler.kind])
          throw new Error(`${options.name}: duplicate ${handler.kind} handler`);
        workflow[handler.kind]({ ...handler.options, fn: handler.fn });
        break;
      case 'task':
      case 'durableTask':
      case 'batchTask': {
        const name = handler.options.name ?? handler.method;
        if (!name.trim() || steps.has(name))
          throw new Error(
            `${options.name}: invalid or duplicate task "${name}"`,
          );
        steps.set(name, handler);
      }
    }
  }
  if (!steps.size) throw new Error(`${options.name}: workflow has no tasks`);

  const built = new Map<string, Declaration>();
  const visiting = new Set<string>();

  /** Resolve parents before their child and reject cycles in the active path. */
  function add(name: string): Declaration {
    const existing = built.get(name);
    if (existing) return existing;
    const step = steps.get(name);
    if (!step) throw new Error(`${options.name}: unknown parent "${name}"`);
    if (visiting.has(name))
      throw new Error(`${options.name}: circular dependency at "${name}"`);
    visiting.add(name);
    const names = step.options.parents;
    if (names && new Set(names).size !== names.length)
      throw new Error(`${options.name}: duplicate parent for "${name}"`);
    const parents = names?.map(add);
    const args = { name, parents, fn: step.fn };
    const task =
      step.kind === 'batchTask'
        ? workflow.batchTask({ ...step.options, ...args })
        : step.kind === 'durableTask'
          ? workflow.durableTask({ ...step.options, ...args })
          : workflow.task({ ...step.options, ...args });
    visiting.delete(name);
    built.set(name, task);
    return task;
  }

  for (const name of steps.keys()) add(name);
  return workflow;
}
