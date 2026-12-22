import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ExpressAdapter } from '@nestjs/platform-express';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { HatchetClient } from '@usex/nestjs-hatchet';
import { AppModule } from './app.js';

for (const [driver, Adapter] of [
  ['apollo', ExpressAdapter],
  ['apollo', FastifyAdapter],
  ['mercurius', FastifyAdapter],
] as const) {
  test(`${driver} on ${Adapter.name} resolves Hatchet runs over HTTP`, async (t) => {
    const id = randomUUID();
    const client = {
      runNoWait: t.mock.fn(async () => ({ getWorkflowRunId: async () => id })),
      runs: { get_status: t.mock.fn(async () => 'COMPLETED') },
    };
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register(driver, {})],
    })
      .overrideProvider(HatchetClient)
      .useValue(client)
      .compile();
    const app = moduleRef.createNestApplication(new Adapter());
    t.after(() => app.close());
    await app.listen(0, '127.0.0.1');
    /** Send the same JSON a GraphQL client would send. */
    async function execute(query: string) {
      const response = await fetch((await app.getUrl()) + '/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      assert.equal(response.status, 200);
      return response.json();
    }
    assert.deepEqual(
      await execute('mutation { submitGreeting(name: "Ada") }'),
      { data: { submitGreeting: id } },
    );
    assert.deepEqual(client.runNoWait.mock.calls[0].arguments, [
      'greeting',
      { name: 'Ada' },
    ]);
    assert.deepEqual(await execute(`{ greetingStatus(id: "${id}") }`), {
      data: { greetingStatus: 'COMPLETED' },
    });
    assert.deepEqual(client.runs.get_status.mock.calls[0].arguments, [id]);
    assert.ok((await execute('{ greetingStatus(id: "bad") }')).errors);
    assert.equal(client.runs.get_status.mock.callCount(), 1);
  });
}
