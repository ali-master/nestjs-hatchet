import { Counter, Histogram, Registry } from 'prom-client';
import { HatchetMetrics } from '../lib/index.js';
it('exports attempts in seconds without run id labels', async () => {
  const registry = new Registry();
  const opts = {
    labelNames: ['kind', 'name', 'connection'],
    registers: [registry],
    help: 'local',
  };
  new HatchetMetrics(
    new Counter({ ...opts, name: 'jobs' }),
    new Histogram({ ...opts, name: 'duration' }),
  ).record({
    kind: 'task.completed',
    name: 'test',
    runId: 'private',
    elapsedMs: 250,
  });
  const output = await registry.metrics();
  expect(output).toMatch(/duration_sum.* 0.25/);
  expect(output).not.toContain('private');
});
