import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
export interface WorkerScalePolicy {
  min: number;
  max: number;
  slots: number;
  intervalMs: number;
  downDelayMs: number;
  load(): Promise<{ queued: number; running: number; replicas: number }>;
  scale(replicas: number): Promise<void>;
  onError(error: unknown): void;
}
/** A single elected control loop drives an application-owned replica target. */
export class HatchetAutoscaler
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;
  private underloaded?: number;
  private closed = false;
  constructor(private readonly policy: WorkerScalePolicy) {
    const { min, max, slots, intervalMs, downDelayMs } = policy;
    if (
      ![min, max, slots, intervalMs, downDelayMs].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) ||
      min > max ||
      slots < 1 ||
      intervalMs < 1
    )
      throw Error('Invalid scaling policy');
  }
  /** Coalesce concurrent metric requests. */
  tick(now = Date.now()) {
    if (this.closed) return Promise.resolve();
    return (this.pending ??= this.evaluate(now).finally(() => {
      this.pending = undefined;
    }));
  }
  private async evaluate(now: number) {
    const p = this.policy;
    try {
      const { queued, running, replicas } = await p.load();
      if (
        ![queued, running, replicas].every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        )
      )
        throw Error('Invalid workload counters');
      const desired = Math.max(
        p.min,
        Math.min(p.max, Math.ceil((queued + running) / p.slots)),
      );
      if (desired < replicas) {
        this.underloaded ??= now;
        if (now - this.underloaded < p.downDelayMs) return;
      } else this.underloaded = undefined;
      if (!this.closed && desired !== replicas) {
        await p.scale(desired);
        this.underloaded = undefined;
      }
    } catch (error) {
      this.underloaded = undefined;
      p.onError(error);
    }
  }
  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), this.policy.intervalMs);
    this.timer.unref();
    return this.tick();
  }
  async onModuleDestroy() {
    this.closed = true;
    clearInterval(this.timer);
    await this.pending;
  }
}
