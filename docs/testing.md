# Test and troubleshoot

## Run a handler without Hatchet

Install `@nestjs/testing` for your Nest major. The following test uses Node's built-in test runner after TypeScript compilation. It needs no Docker engine, token or network connection.

```ts
import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { HatchetClient, HatchetModule, HatchetRegistry, StandaloneTask } from '@usex/nestjs-hatchet';
import { createTestClient, runTask } from '@usex/nestjs-hatchet/testing';

class MathTasks {
  @StandaloneTask({ name: 'double' })
  double({ n }: { n: number }) {
    return { n: n * 2 };
  }
}

test('double calls the Nest provider', async () => {
  const app = await Test.createTestingModule({
    imports: [HatchetModule.forRoot({ autoStart: false })],
    providers: [MathTasks],
  })
    .overrideProvider(HatchetClient)
    .useValue(createTestClient())
    .compile();

  try {
    await app.init();
    const registry = app.get(HatchetRegistry);
    const result = await runTask(registry, 'double', 'double', { n: 4 }, {});
    assert.deepEqual(result, { n: 8 });
  } finally {
    await app.close();
  }
});
```

`createTestClient()` builds SDK declarations. `runTask` locates a task by its registered workflow and step names. For a standalone task both names are the same. Pass only the context methods your handler uses, such as a fake `parentOutput` or `sleepFor`. For a batch, supply a map of task run IDs to inputs.

This calls the handler through Nest's dependency and request pipeline. Use the engine for scheduling, dependency ordering, retries, actual batching and durable replay. The [offline suite](../tests/workflow.e2e.spec.ts) includes request-scoped providers and failure cases.

## Exercise producer code

Run `npm run sample:features` for a self-checking [offline example](../sample/src/features/demo.ts). It invokes a real decorated handler with `runTask` and exercises a mocked submission with a simulated retry. The mock clock advances configured delays only. It does not simulate engine scheduling or replay.

```ts
import { HatchetMockClient, hatchetMatchers } from '@usex/nestjs-hatchet/testing';

const client = new HatchetMockClient();
client.mockTask('charge', { paid: true }, { failures: [Error('busy')], retries: 1, delayMs: 100 });
const pending = client.run('charge', { order: '42' });
client.clock.advance(100);
expect(await pending).toEqual({ paid: true });
expect(hatchetMatchers.toHaveTriggeredWorkflow(client, 'charge').pass).toBe(true);
```

With Jest or Vitest, register `expect.extend(hatchetMatchers)` for the custom assertion. Add the matcher to your project's assertion types when using TypeScript. For dependency injection, import `HatchetTestingModule.forRoot({ mock: true })` and configure the injected `HatchetMockClient` before invoking producers.

## Choose a test target

| Command | What it verifies |
| --- | --- |
| `npm run test:containers` | Disposable Hatchet Lite and PostgreSQL, including relay concurrency and recovery |
| `npm run test:orm` | [TypeORM, Prisma and MikroORM transactions](../sample/outbox/orm.test.mjs) on disposable PostgreSQL |
| `npm run test:labs` | Disposable Full stack including [typed submissions, metadata propagation, cron registration and a static quota](../tests/decorators.live.spec.ts) |

These three commands require Docker. The Labs test registers the scheduled workflow and submits work directly. It does not wait for the next daily cron tick.


Run `npm test` for offline checks. Run `npm run test:graphql` for the separate GraphQL app. Use `npm run test:local` for Full, `npm run test:lite` for Lite and `npm run test:labs` for an isolated full stack. Consult [test targets and Cloud opt-ins](cloud-testing.md) before using a tenant with real data.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Missing token or endpoint | Explicit `config` requires a token. If the token lacks routing hints, provide `host` or both full addresses. Check the [precedence rules](configuration.md). |
| Worker cannot connect | Verify the gRPC address separately from the dashboard URL. Check TLS and the published Compose ports. |
| Unknown workflow or task | Register the class in `providers`, await Nest initialization and check the registered name. A producer with no local declaration can submit by name using `client.runNoWait`. |
| Task requires `@Workflow()` | Put step and outcome decorators on a workflow class or switch to a standalone decorator. |
| Invalid worker assignment | Use unique names, assign every workflow when using several workers and avoid empty worker groups. |
| Worker starts but no tasks run | Check the tenant, namespace, worker labels, pause state, available slots, concurrency and rate limits. |
| Client cannot find a dependency | Import the module exporting that dependency in `forRootAsync` or `forFeature`. Check the visibility of the root client. |
| HTTP 401 or 403 from a resource | Verify token permissions, endpoint entitlement and whether the operation requires an authenticated user session. |
| Signed delivery fails | Check the signing secret and endpoint ID. Mount before body parsing and preserve the original bytes. See [serverless](serverless.md). |
| Script keeps running | Close Nest and review the [SDK listener and worker lifecycle](workers.md#start-manually). |
