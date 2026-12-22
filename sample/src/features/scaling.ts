import { HatchetAutoscaler, HatchetClient } from '@usex/nestjs-hatchet';
/** Connect an isolated tenant to the deployment's replica controls. */
export function controller(
  client: HatchetClient,
  current: () => Promise<number>,
  scale: (count: number) => Promise<void>,
) {
  return new HatchetAutoscaler({
    min: 1,
    max: 10,
    slots: 5,
    intervalMs: 15000,
    downDelayMs: 120000,
    scale,
    onError: console.error,
    async load() {
      const { queued = 0, running = 0 } =
        await client.metrics.getTaskStatusMetrics({
          since: new Date(Date.now() - 86400000).toISOString(),
        });
      return { queued, running, replicas: await current() };
    },
  });
}
