import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TaskWorkflowDeclaration } from '@hatchet-dev/typescript-sdk/v1';
import {
  HatchetClient,
  HatchetModule,
  HatchetRegistry,
  InjectHatchet,
  InjectWorkflow,
} from '../lib/index.js';
import { createTestClient } from '../lib/testing/index.js';

/** Supply an offline client for each async registration strategy. */
@Injectable()
class ClientFactory {
  /** Preserve the SDK prototype without initializing a network client. */
  createHatchetOptions() {
    return { client: Object.create(HatchetClient.prototype) as HatchetClient };
  }
}

/** Export the options provider across the module boundary. */
@Module({ providers: [ClientFactory], exports: [ClientFactory] })
class Shared {}

it.each([
  { useClass: ClientFactory },
  { imports: [Shared], useExisting: ClientFactory },
  {
    imports: [Shared],
    inject: [ClientFactory],
    useFactory: async (factory: ClientFactory) =>
      factory.createHatchetOptions(),
  },
])('supports async root options and client injection', async (options) => {
  /** Resolve the root client through the injection decorator. */
  @Injectable()
  class Producer {
    constructor(@InjectHatchet() readonly client: unknown) {}
  }
  const app = await Test.createTestingModule({
    imports: [HatchetModule.forRootAsync(options)],
    providers: [Producer],
  }).compile();
  await app.init();
  expect(app.get(Producer).client).toBeInstanceOf(HatchetClient);
  await app.close();
});

it('registers a native SDK declaration from an async feature factory and exports it by name', async () => {
  /** Consume the declaration exported by the feature module. */
  @Injectable()
  class Producer {
    constructor(
      @InjectWorkflow('ping') readonly ping: TaskWorkflowDeclaration,
    ) {}
  }
  const app = await Test.createTestingModule({
    imports: [
      HatchetModule.forRoot({
        isGlobal: true,
        workers: [{ name: 'test' }],
        autoStart: false,
      }),
      HatchetModule.forFeature({
        name: 'ping',
        worker: 'test',
        inject: [HatchetClient],
        useFactory: async (client: HatchetClient) =>
          client.task({ name: 'ping', fn: () => ({ ok: true }) }),
      }),
    ],
    providers: [Producer],
  })
    .overrideProvider(HatchetClient)
    .useValue(createTestClient())
    .compile();
  await app.init();
  expect(app.get(Producer).ping).toBe(
    app.get(HatchetRegistry).getWorkflow('ping'),
  );
  await app.close();
});
