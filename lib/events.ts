import { Logger, SetMetadata } from '@nestjs/common';
export type HatchetEventKind =
  | 'task.started'
  | 'task.completed'
  | 'task.failed'
  | 'task.retry'
  | 'worker.ready'
  | 'worker.draining'
  | 'worker.shutdown'
  | 'worker.error';
export interface HatchetEvent {
  kind: HatchetEventKind;
  connection?: string;
  name: string;
  workflow?: string;
  attempt?: number;
  runId?: string;
  elapsedMs?: number;
  error?: unknown;
}
const LISTENER = Symbol('hatchet.listener');
/** Observe local worker and task lifecycle transitions on singleton providers. */
export const OnHatchetEvent = (...kinds: HatchetEventKind[]) =>
  SetMetadata(LISTENER, kinds);
export const OnTaskStarted = () => OnHatchetEvent('task.started');
export const OnTaskCompleted = () => OnHatchetEvent('task.completed');
export const OnTaskFailed = () => OnHatchetEvent('task.failed');
export const OnTaskRetry = () => OnHatchetEvent('task.retry');
export const OnWorkerReady = () => OnHatchetEvent('worker.ready');
export const OnWorkerShutdown = () => OnHatchetEvent('worker.shutdown');
export const OnWorkerDraining = () => OnHatchetEvent('worker.draining');
export const OnWorkerError = () => OnHatchetEvent('worker.error');
/** Hold listeners per explorer so contexts cannot subscribe to another app. */
export class LocalEvents {
  private listeners = new Map<
    string,
    { kinds: HatchetEventKind[]; fn: (event: HatchetEvent) => unknown }
  >();
  /** A shared prototype method can belong to distinct provider instances. */
  listen(id: string, instance: object, handler: Function, isStatic: boolean) {
    const kinds = Reflect.getMetadata(LISTENER, handler);
    if (!kinds) return;
    if (!isStatic) throw new Error('Hatchet listeners must be singletons');
    this.listeners.set(id, { kinds, fn: handler.bind(instance) });
  }
  /** Isolate observer failures from the result of the job. */
  async emit(event: HatchetEvent) {
    for (const { kinds, fn } of this.listeners.values()) {
      if (kinds.length && !kinds.includes(event.kind)) continue;
      try {
        await fn({ ...event });
      } catch {
        Logger.warn('Listener failed for ' + event.kind, 'HatchetEvents');
      }
    }
  }
  /** Observe one attempt, preserving the original exception. */
  async attempt(
    info: Omit<HatchetEvent, 'kind'>,
    invoke: () => Promise<unknown>,
  ) {
    if (!this.listeners.size) return invoke();
    if (info.attempt) await this.emit({ ...info, kind: 'task.retry' });
    await this.emit({ ...info, kind: 'task.started' });
    const start = performance.now();
    try {
      const result = await invoke();
      await this.emit({
        ...info,
        kind: 'task.completed',
        elapsedMs: performance.now() - start,
      });
      return result;
    } catch (error) {
      await this.emit({
        ...info,
        kind: 'task.failed',
        error,
        elapsedMs: performance.now() - start,
      });
      throw error;
    }
  }
}
