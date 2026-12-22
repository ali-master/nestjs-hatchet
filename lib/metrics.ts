import { OnHatchetEvent, type HatchetEvent } from './events.js';
type Labels = { name: string; kind: string; connection: string };
/** Forward lifecycle counts and durations to application-owned Prometheus instruments. */
export class HatchetMetrics {
  constructor(
    private readonly counter: { inc(labels: Labels): unknown },
    private readonly duration: {
      observe(labels: Labels, seconds: number): unknown;
    },
  ) {}
  @OnHatchetEvent()
  record({ kind, name, connection, elapsedMs }: HatchetEvent) {
    const labels = { kind, name, connection: connection ?? 'default' };
    this.counter.inc(labels);
    if (elapsedMs !== undefined)
      this.duration.observe(labels, elapsedMs / 1000);
  }
}
