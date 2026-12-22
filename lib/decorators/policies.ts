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
  const role: TaskMetadata | undefined =
    Reflect.getMetadata(HATCHET_TASK, fn) ??
    (Reflect.getMetadata(TRIGGER, fn)
      ? { kind: 'standalone', options: { name: method } }
      : undefined);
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
import {
  RateLimitDuration,
  type CreateRateLimitOpts,
} from '@hatchet-dev/typescript-sdk/v1';
const QUOTA = Symbol('hatchet.quota');
type Limit = NonNullable<TaskOptions['rateLimits']>[number];
/** Use a static tenant quota or a CEL expression evaluated for each input. */
export function RateLimit(
  opts: (
    | { key: string; limit: number }
    | { dynamicKey: string; limit: number | string }
  ) & {
    duration: RateLimitDuration | keyof typeof RateLimitDuration;
    units?: Limit['units'];
  },
): MethodDecorator {
  const duration =
    typeof opts.duration === 'string'
      ? RateLimitDuration[opts.duration]
      : opts.duration;
  if (
    duration == null ||
    duration < 0 ||
    (typeof opts.limit === 'number' &&
      (!Number.isSafeInteger(opts.limit) || opts.limit <= 0))
  )
    throw new Error('Invalid quota');
  const units = opts.units ?? 1;
  return (target, key, descriptor) => {
    const limit: Limit =
      'key' in opts
        ? { staticKey: opts.key, units }
        : { ...opts, units, duration };
    if ('key' in opts)
      Reflect.defineMetadata(
        QUOTA,
        { key: opts.key, limit: opts.limit, duration },
        descriptor.value!,
      );
    policy({ rateLimits: [limit] })(target, key, descriptor);
  };
}
/** Read a static quota for the owning connection only. */
export function quota(fn: Function): CreateRateLimitOpts | undefined {
  return Reflect.getMetadata(QUOTA, fn);
}
const TRIGGER = Symbol('hatchet.trigger');
/** Attach a server trigger, defaulting standalone names to the method name. */
function trigger(on: { event?: string; cron?: string }): MethodDecorator {
  return (_target, _key, descriptor) => {
    const fn = descriptor.value!;
    Reflect.defineMetadata(TRIGGER, true, fn);
    policy({ on }, true)(_target, _key, descriptor);
  };
}
/** Trigger a standalone task from an event key. */
export function OnEvent(event: string) {
  if (!event.trim()) throw new Error('Empty event');
  return trigger({ event });
}
/** Register a recurring trigger with the workflow definition on the engine. */
export function Cron(
  expression: string,
  { timezone }: { timezone?: string } = {},
) {
  if (timezone) new Intl.DateTimeFormat('en', { timeZone: timezone });
  if (expression.trim().split(/\s+/).length !== 5)
    throw new Error('Expected five cron fields');
  return trigger({
    cron: (timezone ? 'CRON_TZ=' + timezone + ' ' : '') + expression.trim(),
  });
}
/** Map regular wall-clock intervals to an exact cron expression. */
export function Every(interval: string) {
  const match = /^([1-9]\d*)(m|h)$/.exec(interval);
  if (!match) throw new Error('Use whole minutes or hours');
  const n = Number(match[1]),
    minutes = match[2] === 'm',
    period = minutes ? 60 : 24;
  if (period % n) throw new Error('Interval must divide an hour or day');
  const field = n === period ? '0' : '*/' + n;
  return Cron(minutes ? field + ' * * * *' : '0 ' + field + ' * * *');
}
