import { Test } from '@nestjs/testing';
import { HatchetModule } from '../lib/index.js';
import { HatchetSandbox } from '../lib/sandbox/index.js';
import { cloud, liveOptions } from './support/live.js';

it.runIf(cloud && process.env.HATCHET_SANDBOX_TEST === '1')(
  'writes and reads a file in a disposable provider workspace',
  async () => {
    const app = await Test.createTestingModule({
      imports: [HatchetModule.forRoot(liveOptions())],
      providers: [HatchetSandbox],
    }).compile();
    await app.init();
    try {
      const content = await app.get(HatchetSandbox).run(
        {
          provider: process.env.HATCHET_SANDBOX_PROVIDER,
          idleTimeoutMs: 120000,
        },
        async (sandbox) => {
          await sandbox.files.write('nest.txt', 'hello');
          const result = await sandbox.exec('cat nest.txt');
          return result.stdout;
        },
      );
      expect(content.trim()).toBe('hello');
    } finally {
      await app.close();
    }
  },
  180000,
);
