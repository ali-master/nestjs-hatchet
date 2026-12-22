import { Test } from '@nestjs/testing';
import {
  HatchetTestingModule,
  HatchetMockClient,
  hatchetMatchers,
} from '../lib/testing/index.js';
import { HatchetClient } from '../lib/index.js';
it('retries with a deterministic clock and records workflow attempts', async () => {
  const app = await Test.createTestingModule({
    imports: [HatchetTestingModule.forRoot({ mock: true })],
  }).compile();
  await app.init();
  const mock = app
    .get(HatchetMockClient)
    .mockWorkflow(
      'pay',
      { receipt: 1 },
      { failures: [Error('busy')], delayMs: 50, retries: 1 },
    );
  const run = app.get(HatchetClient).run('pay', {});
  expect(mock.history).toHaveLength(1);
  mock.clock.advance(50);
  expect(await run).toEqual({ receipt: 1 });
  expect(mock.history.map((h) => h.attempt)).toEqual([0, 1]);
  expect.extend(hatchetMatchers);
  (
    expect(mock) as unknown as { toHaveTriggeredWorkflow(name: string): void }
  ).toHaveTriggeredWorkflow('pay');
  await expect(mock.run('unknown', {})).rejects.toThrow('No mock');
  await app.close();
});
