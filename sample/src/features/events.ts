import { OnHatchetEvent, type HatchetEvent } from '@usex/nestjs-hatchet';
/** Emit only public event fields. */
export class Audit {
  @OnHatchetEvent('task.failed', 'worker.draining') record({
    name,
    kind,
  }: HatchetEvent) {
    console.log(name, kind);
  }
}
