import type { Provider } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  HatchetClient,
  HatchetModule,
  HatchetRegistry,
  type HatchetWorkerOptions,
} from '../../lib/index.js';
import { createTestClient } from '../../lib/testing/index.js';

/** Model an SDK worker whose start promise resolves only after stop(). */
export function fakeWorker() {
  const { promise, resolve } = Promise.withResolvers<void>();
  return {
    start: vi.fn(() => promise),
    waitUntilReady: vi.fn(async () => {}),
    stop: vi.fn(async () => resolve()),
  };
}

/** Compile a Nest test module with real SDK declarations and offline workers. */
export async function setup(
  providers: Provider[],
  workers: HatchetWorkerOptions[] = [],
  autoStart = false,
) {
  const client = {
    ...createTestClient(),
    worker: vi.fn(async () => fakeWorker()),
  };
  const app = await Test.createTestingModule({
    imports: [HatchetModule.forRoot({ workers, autoStart })],
    providers,
  })
    .overrideProvider(HatchetClient)
    .useValue(client)
    .compile();
  return { app, client, registry: app.get(HatchetRegistry) };
}
