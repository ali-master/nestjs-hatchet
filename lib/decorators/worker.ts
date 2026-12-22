import { Inject, SetMetadata } from '@nestjs/common';
import type { Worker as NativeWorker } from '@hatchet-dev/typescript-sdk/v1';
import { HatchetRegistry } from '../services/hatchet-registry.service.js';
export type Worker = NativeWorker;
export const WORKER = Symbol('hatchet.worker');
/** Default assignment for all declarations in a Nest provider. */
export function Worker(name: string, connection?: string) {
  return SetMetadata(WORKER, { name, connection });
}
/** Access a worker only after startup, never during provider construction. */
export class WorkerRef {
  constructor(
    private readonly registry: HatchetRegistry,
    readonly name: string,
  ) {}
  get current() {
    return this.registry.getWorker(this.name);
  }
  pause() {
    return this.current.pause();
  }
  resume() {
    return this.current.unpause();
  }
}
const token = (name: string, connection?: string) =>
  'HatchetWorker:' + JSON.stringify([connection, name]);
/** Inject a deferred handle exported by the root. */
export const InjectWorker = (name: string, connection?: string) =>
  Inject(token(name, connection));
/** Create a lazy handle for one registered worker. */
export const workerProvider = (name: string, connection?: string) => ({
  provide: token(name, connection),
  inject: [HatchetRegistry],
  useFactory: (registry: HatchetRegistry) => new WorkerRef(registry, name),
});
