import type { TaskOptions, TaskMetadata } from './task.decorator.js';
import { HATCHET_TASK } from '../hatchet.constants.js';
const POLICY = Symbol('hatchet.policy');

/** Merge independently of decorator order, without mutating inherited options. */
export function policy(
  settings: object,
  workflowOnly = false,
): MethodDecorator & ClassDecorator {
  return (
    target: object,
    key?: string | symbol,
    descriptor?: PropertyDescriptor,
  ) => {
    const host = descriptor?.value ?? target;
    const entries = Reflect.getOwnMetadata(POLICY, host) ?? [];
    Reflect.defineMetadata(
      POLICY,
      [...entries, { settings, workflowOnly }],
      host,
    );
  };
}

/** Resolve policies at discovery so Nest enhancers can coexist. */
export function applyPolicies<T extends object>(
  host: object,
  options: T,
  workflow = true,
): T {
  const merged = { ...options };
  for (const { settings, workflowOnly } of Reflect.getMetadata(POLICY, host) ??
    []) {
    if (workflowOnly && !workflow)
      throw new Error('Workflow policy requires a standalone task or workflow');
    for (const key of Object.keys(settings)) {
      if (Object.hasOwn(merged, key))
        throw new Error('Duplicate Hatchet policy: ' + key);
    }
    Object.assign(merged, settings);
  }
  return merged;
}

/** Read the unmodified task metadata before applying composable policies. */
export function taskMetadata(
  fn: Function,
  method: string,
): TaskMetadata | undefined {
  const role: TaskMetadata | undefined = Reflect.getMetadata(HATCHET_TASK, fn);
  if (!role) return;
  return {
    ...role,
    options: applyPolicies(
      fn,
      role.options,
      role.kind.startsWith('standalone'),
    ),
  } as TaskMetadata;
}

/** Set retries and optional exponential backoff on a task. */
export function Retry(
  retries: number,
  backoff?: TaskOptions['backoff'],
): MethodDecorator {
  if (!Number.isSafeInteger(retries) || retries < 0)
    throw new Error('Invalid retries');
  return policy({ retries, ...(backoff && { backoff }) });
}
/** Bound execution and queue wait separately using SDK durations. */
export const Timeout = (
  executionTimeout: NonNullable<TaskOptions['executionTimeout']>,
  scheduleTimeout?: TaskOptions['scheduleTimeout'],
): MethodDecorator =>
  policy({
    executionTimeout,
    ...(scheduleTimeout !== undefined && { scheduleTimeout }),
  });
/** Limit parallel runs per CEL key across workers. */
export const Concurrency = (
  concurrency: NonNullable<TaskOptions['concurrency']>,
) => policy({ concurrency });
/** Require a matching label on the worker. */
export const RequiresWorkerLabels = (
  labels: NonNullable<TaskOptions['desiredWorkerLabels']>,
): MethodDecorator =>
  policy({
    desiredWorkerLabels: Object.fromEntries(
      Object.entries(labels).map(([key, v]) => [key, { ...v, required: true }]),
    ),
  });
/** Use server-side TTL or status keys on workflows and standalone tasks. */
export const Idempotent = (
  idempotency: import('@hatchet-dev/typescript-sdk/v1').IdempotencyConfig,
) => policy({ idempotency }, true);
/** Set the version registered with Hatchet. */
export function WorkflowVersion(version: string) {
  if (!version.trim()) throw new Error('Empty version');
  return policy({ version }, true);
}
