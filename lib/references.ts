import { HatchetExecutionContext } from './context/execution.js';
import type {
  HatchetClient,
  InputType,
  OutputType,
  RunOpts,
} from '@hatchet-dev/typescript-sdk/v1';
import { Inject, type Type } from '@nestjs/common';
import { HATCHET_WORKFLOW, HATCHET_TASK } from './hatchet.constants.js';
import { getHatchetToken } from './decorators/inject-hatchet.decorator.js';

type Method = (...args: any[]) => any;
export type Reference = Type | Method | { readonly name: string };
/** Share a contract with producers without importing a worker. */
export function workflowContract<I extends InputType, O extends OutputType>(
  name: string,
) {
  return { name, types: undefined as [I, O] | undefined };
}
type Signature<T> = T extends { types: infer S }
  ? NonNullable<S>
  : T extends Method
    ? [Parameters<T>[0], Awaited<ReturnType<T>>]
    : T extends Type<infer C>
      ? Signature<C>
      : T extends object
        ? [
            Parameters<Extract<T[keyof T], Method>>[0],
            {
              [
                K in keyof T as T[K] extends Method ? K : never
              ]: T[K] extends Method ? Awaited<ReturnType<T[K]>> : never;
            },
          ]
        : never;
declare const client: HatchetClient;
type PendingRun<O extends OutputType> = ReturnType<
  typeof client.runNoWait<InputType, O>
>;
/** Preserve the SDK input and result types at the injection site. */
export type WorkflowRef<T> =
  Signature<T> extends [infer I, infer O]
    ? {
        run(input: I, opts?: RunOpts): Promise<O>;
        runNoWait(
          input: I,
          opts?: RunOpts,
        ): PendingRun<O extends OutputType ? O : OutputType>;
      }
    : never;
export type TaskRef<T extends Method> = WorkflowRef<T>;
/** Resolve metadata once at module registration. */
export function referenceName(ref: Reference): string {
  const task = Reflect.getMetadata(HATCHET_TASK, ref);
  const name =
    typeof ref === 'function'
      ? (Reflect.getMetadata(HATCHET_WORKFLOW, ref)?.name ??
        (task?.kind.startsWith('standalone') ? task.options.name : undefined))
      : ref.name;
  if (!name?.trim())
    throw new Error(
      'Expected a workflow class, standalone task or workflow contract',
    );
  return name;
}
/** Identifier for a typed remote or local reference. */
export const referenceToken = (ref: Reference, connection?: string) =>
  'HatchetRef:' + JSON.stringify([connection, referenceName(ref)]);
/** Inject a standalone method as a typed trigger. */
export const InjectTask = (task: Method, connection?: string) =>
  Inject(referenceToken(task, connection));
/** Bind triggers by name without requiring a local workflow declaration. */
export function referenceProvider(ref: Reference, connection?: string) {
  const name = referenceName(ref);
  return {
    provide: referenceToken(ref, connection),
    inject: [getHatchetToken(connection), HatchetExecutionContext],
    useFactory: (client: HatchetClient, context: HatchetExecutionContext) => {
      const standalone =
        typeof ref === 'function' && Reflect.hasMetadata(HATCHET_TASK, ref);
      const runNoWait = async (input: InputType, opts?: RunOpts) => {
        const run = await client.runNoWait(name, input, context.options(opts));
        // Match TaskWorkflowDeclaration so a remote task returns its own step output.
        if (standalone) run._standaloneTaskName = name;
        return run;
      };
      return {
        run: async (input: InputType, opts?: RunOpts) =>
          standalone
            ? (await runNoWait(input, opts)).output
            : client.run(name, input, context.options(opts)),
        runNoWait,
      };
    },
  };
}
