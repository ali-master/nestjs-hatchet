import type {
  CreateBatchTaskWorkflowOpts,
  CreateDurableTaskWorkflowOpts,
  CreateOnFailureTaskOpts,
  CreateOnSuccessTaskOpts,
  CreateTaskWorkflowOpts,
  CreateWorkflowDurableTaskOpts,
  CreateWorkflowTaskOpts,
} from '@hatchet-dev/typescript-sdk/v1';
import { SetMetadata } from '@nestjs/common';
import { HATCHET_TASK } from '../hatchet.constants.js';

type Step<T> = Omit<T, 'fn' | 'parents' | 'name'> & {
  name?: string;
  parents?: readonly string[];
};
type Standalone<T> = Omit<T, 'fn'> & { worker?: string; connection?: string };
type ServerlessTaskOptions = {
  /** Set false for pure serverless tasks that never call the engine. */
  hatchetClient?: boolean;
};
export type TaskOptions = Step<Omit<CreateWorkflowTaskOpts, 'batch'>> &
  ServerlessTaskOptions;
export type DurableTaskOptions = Step<CreateWorkflowDurableTaskOpts>;
export type BatchTaskOptions = Omit<
  TaskOptions,
  'hatchetClient' | 'maxReassignmentsAllowed'
> &
  Pick<CreateBatchTaskWorkflowOpts, 'batch'>;
export type FailureOptions = Omit<CreateOnFailureTaskOpts, 'fn'>;
export type SuccessOptions = Omit<CreateOnSuccessTaskOpts, 'fn'>;

export type StandaloneTaskOptions = Standalone<
  Omit<CreateTaskWorkflowOpts, 'batch'>
> &
  ServerlessTaskOptions;
export type StandaloneDurableTaskOptions = Standalone<
  Omit<CreateDurableTaskWorkflowOpts, 'batch'>
>;
export type StandaloneBatchTaskOptions =
  Standalone<CreateBatchTaskWorkflowOpts>;
export type TaskMetadata =
  | { kind: 'task'; options: TaskOptions }
  | { kind: 'durableTask'; options: DurableTaskOptions }
  | { kind: 'batchTask'; options: BatchTaskOptions }
  | { kind: 'onFailure'; options: FailureOptions }
  | { kind: 'onSuccess'; options: SuccessOptions }
  | { kind: 'standalone'; options: StandaloneTaskOptions }
  | { kind: 'standaloneDurable'; options: StandaloneDurableTaskOptions }
  | { kind: 'standaloneBatch'; options: StandaloneBatchTaskOptions };

/** Attach one Hatchet role to a named instance method. */
function decorate(metadata: TaskMetadata): MethodDecorator {
  return (target, key, descriptor) => {
    if (
      typeof target === 'function' ||
      typeof key !== 'string' ||
      typeof descriptor.value !== 'function'
    ) {
      throw new Error('Hatchet handlers must be named instance methods');
    }
    if (Reflect.hasOwnMetadata(HATCHET_TASK, descriptor.value)) {
      throw new Error(`Multiple Hatchet decorators on ${key}`);
    }
    SetMetadata(HATCHET_TASK, metadata)(target, key, descriptor);
  };
}

/** Define a DAG step. Parent names refer to registered steps in this workflow. */
export const Task = (options: TaskOptions = {}) =>
  decorate({ kind: 'task', options });

/** Define a step that can suspend and resume through DurableContext. */
export const DurableTask = (options: DurableTaskOptions = {}) =>
  decorate({ kind: 'durableTask', options });

/** Process a batch of DAG inputs keyed by task run ID. */
export const BatchTask = (options: BatchTaskOptions) =>
  decorate({ kind: 'batchTask', options });

/** Handle terminal workflow failure after task retries are exhausted. */
export const OnFailure = (options: FailureOptions = {}) =>
  decorate({ kind: 'onFailure', options });

/** Run once the workflow's regular steps have succeeded. */
export const OnSuccess = (options: SuccessOptions = {}) =>
  decorate({ kind: 'onSuccess', options });

/** Expose a method as an independently triggerable workflow. */
export const StandaloneTask = (options: StandaloneTaskOptions) =>
  decorate({ kind: 'standalone', options });

/** Expose a durable workflow that can wait for time, events or child runs. */
export const StandaloneDurableTask = (options: StandaloneDurableTaskOptions) =>
  decorate({ kind: 'standaloneDurable', options });

/** Group independent runs by batch size or interval before invoking the method. */
export const StandaloneBatchTask = (options: StandaloneBatchTaskOptions) =>
  decorate({ kind: 'standaloneBatch', options });
