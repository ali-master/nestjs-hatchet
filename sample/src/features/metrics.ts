import { Counter, Histogram, Registry } from 'prom-client';
import { HatchetMetrics } from '@usex/nestjs-hatchet';
export const registry = new Registry();
const opts = {
  labelNames: ['kind', 'name', 'connection'],
  registers: [registry],
};
export const metrics = {
  provide: HatchetMetrics,
  useFactory: () =>
    new HatchetMetrics(
      new Counter({
        ...opts,
        name: 'hatchet_events_total',
        help: 'Local lifecycle events',
      }),
      new Histogram({
        ...opts,
        name: 'hatchet_attempt_seconds',
        help: 'Local attempt duration',
      }),
    ),
};
