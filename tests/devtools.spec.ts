import { Test } from '@nestjs/testing';
import { SerializedGraph } from '@nestjs/core';
import { StandaloneTask, HatchetClient, HatchetModule } from '../lib/index.js';
import { createTestClient } from '../lib/testing/index.js';
it('registers a task entrypoint in the Nest graph', async () => {
  class Jobs {
    @StandaloneTask({ name: 'send-mail' }) send() {}
  }
  const app = await Test.createTestingModule({
    imports: [
      HatchetModule.forRoot({ client: createTestClient() as HatchetClient }),
    ],
    providers: [Jobs],
  }).compile({ snapshot: true });
  await app.init();
  expect(
    JSON.stringify(app.get(SerializedGraph).toJSON().entrypoints),
  ).toContain('send-mail');
  await app.close();
});
