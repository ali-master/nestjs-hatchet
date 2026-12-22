import { Test } from '@nestjs/testing';
import {
  HatchetModule,
  HatchetRegistry,
  connectionToken,
  InjectHatchet,
  HatchetClient,
  StandaloneTask,
} from '../lib/index.js';
import { createTestClient } from '../lib/testing/index.js';
it('isolates named sync and async roots', async () => {
  class Tasks {
    constructor(
      @InjectHatchet('a') readonly a: HatchetClient,
      @InjectHatchet('b') readonly b: HatchetClient,
    ) {}
    @StandaloneTask({ name: 'pay', connection: 'a' }) pay() {}
  }
  const a = createTestClient() as HatchetClient,
    b = createTestClient() as HatchetClient;
  const app = await Test.createTestingModule({
    imports: [
      HatchetModule.forRoot({ name: 'a', client: a }),
      HatchetModule.forRootAsync({
        name: 'b',
        useFactory: () => ({ client: b }),
      }),
    ],
    providers: [Tasks],
  }).compile();
  await app.init();
  expect(app.get(Tasks).a).toBe(a);
  expect(app.get(Tasks).b).toBe(b);
  const registry = (name: string) =>
    app.get<HatchetRegistry>(connectionToken(HatchetRegistry, name));
  expect(registry('a').getTask('pay').name).toBe('pay');
  expect(() => registry('b').getTask('pay')).toThrow();
  await app.close();
});
it.each([
  { names: ['a', 'a'], error: 'Duplicate Hatchet connection: a' },
  { names: ['b'], error: 'Unknown Hatchet connection: a' },
])('fails bootstrap for $error', async ({ names, error }) => {
  class Jobs {
    @StandaloneTask({ name: 'pay', connection: 'a' }) pay() {}
  }
  const app = await Test.createTestingModule({
    imports: names.map((name) =>
      HatchetModule.forRoot({
        name,
        client: createTestClient() as HatchetClient,
      }),
    ),
    providers: [Jobs],
  }).compile();
  try {
    await expect(app.init()).rejects.toThrow(error);
  } finally {
    // Nest 11 awaits the rejected initialization promise again during close.
    await app
      .close()
      .catch((cause) => expect(cause).toMatchObject({ message: error }));
  }
});
