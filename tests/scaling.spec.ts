import { HatchetAutoscaler } from '../lib/index.js';
it('limits scale-up and delays downscale without overlapping ticks', async () => {
  let queued = 100;
  const scale = vi.fn(),
    load = vi.fn(async () => ({ queued, running: 0, replicas: 2 }));
  const a = new HatchetAutoscaler({
    min: 1,
    max: 5,
    slots: 3,
    intervalMs: 5,
    downDelayMs: 30,
    scale,
    load,
    onError: vi.fn(),
  });
  await Promise.all([a.tick(1), a.tick(1)]);
  expect(load).toHaveBeenCalledOnce();
  expect(scale).toHaveBeenCalledWith(5);
  queued = 0;
  await a.tick(10);
  await a.tick(39);
  expect(scale).toHaveBeenCalledOnce();
  await a.tick(40);
  expect(scale).toHaveBeenLastCalledWith(1);
  await a.onModuleDestroy();
  await a.tick();
  expect(scale).toHaveBeenCalledTimes(2);
});
