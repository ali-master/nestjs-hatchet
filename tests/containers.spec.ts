import { Test } from '@nestjs/testing';
import { HatchetModule, HatchetClient } from '../lib/index.js';
import { startHatchetContainer } from '../lib/testing/index.js';
it.runIf(process.env.TEST_CONTAINERS === '1')(
  'runs a disposable tenant',
  async () => {
    const { config, stop } = await startHatchetContainer();
    try {
      const app = await Test.createTestingModule({
        imports: [HatchetModule.forRoot({ config })],
      }).compile();
      try {
        await app.init();
        expect(await app.get(HatchetClient).workers.list()).toBeDefined();
      } finally {
        await app.close();
      }
    } finally {
      await stop();
    }
  },
  240000,
);
