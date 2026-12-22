import { declarations } from '@hatchet-dev/typescript-sdk/edge';
import type { HatchetRegistry } from '../services/hatchet-registry.service.js';

/** Supply to overrideProvider(HatchetClient).useValue() with autoStart disabled. */
export function createTestClient() {
  return declarations();
}

/** Exercise one Nest handler with a caller-provided context, without an engine. */
export async function runTask(
  registry: HatchetRegistry,
  workflow: string,
  task: string,
  input: unknown,
  context: unknown,
) {
  const definition = registry.getWorkflow(workflow).definition;
  const handler = [...definition._tasks, ...definition._durableTasks].find(
    (item) => item.name === task,
  );
  if (!handler?.fn) throw new Error(`Unknown task "${task}" in "${workflow}"`);
  const invoke = handler.fn as (input: unknown, context: unknown) => unknown;
  return invoke(input, context);
}
export { startHatchetContainer } from './containers.js';
export * from './mock.js';
