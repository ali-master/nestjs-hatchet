---
name: nestjs-hatchet-testing
description: "Test and debug @usex/nestjs-hatchet applications. Use for mock producers, decorated task tests, workflow graph inspection, stuck runs, worker readiness and disposable Hatchet Lite tests."
---

# Test and diagnose NestJS Hatchet

Identify the failing boundary before choosing a test. Examples target `@usex/nestjs-hatchet` 0.3.0 with `@nestjs/testing` matching the application's Nest major.

## Exercise one decorated handler offline

Use the real Nest discovery path so injection, pipes and interceptors still run. A standalone task uses the same name for the workflow and task. For a graph step supply the step name and stub only the context methods it calls.

```ts
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { HatchetRegistry, StandaloneTask } from '@usex/nestjs-hatchet';
import { HatchetTestingModule, runTask } from '@usex/nestjs-hatchet/testing';

class Normalize {
  @StandaloneTask({ name: 'normalize' })
  execute(input: { value: string }) {
    return { value: input.value.trim() };
  }
}

test('normalizes the submitted value', async () => {
  const app = await Test.createTestingModule({
    imports: [HatchetTestingModule.forRoot({ mock: true })],
    providers: [Normalize],
  }).compile();

  try {
    await app.init();
    const registry = app.get(HatchetRegistry);
    const result = await runTask(registry, 'normalize', 'normalize', { value: ' a ' }, {});
    assert.deepEqual(result, { value: 'a' });
  } finally {
    await app.close();
  }
});
```

Compile TypeScript with legacy decorators and emitted metadata. Adapt the test runner to the host app. A direct handler call does not execute parents, retry policies or scheduling.

## Choose a deeper check

- **Producer** — Resolve `HatchetMockClient` from the testing module. Register `mockTask` or `mockWorkflow` before invoking the service. Inspect `history` for the submitted name and input. For configured retry delays, start the call, advance `client.clock` for each delay and then await the result.
- **Graph** — Create a trusted inspection entry with a default export such as `{ providers: [PriceOrder], workers: [{ name: 'billing' }] }`. Include its Nest dependencies. Compile it, then run `npx nestjs-hatchet validate dist/inspect.js` or `npx nestjs-hatchet graph dist/inspect.js mermaid`. The inspector loads the module and runs Nest hooks. Keep unrelated startup side effects out of the entry.
- **Engine** — For actual retries, concurrency or event delivery, use Docker and the optional `testcontainers` dependency. Call `startHatchetContainer()` from `@usex/nestjs-hatchet/testing`, pass its `config` to a real root with workers, await readiness, then trigger work. Close the app and always call the returned `stop()` in cleanup. Keep live Cloud tests opt-in.

## Diagnose an idle run

Check that the submitted workflow name, tenant and namespace match the worker. Confirm registration with `registry.describe()`, then check `registry.workerState(name)`, pause status, label requirements, slot capacity, concurrency and quotas. A producer-only process has no local worker. When `autoStart: false` is intentional, call `await registry.start()` after initialization. Let Nest manage shutdown.

[Testing guide](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/docs/testing.md) · [Inspection entry](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/sample/src/features/inspect.ts) · [Disposable tenant example](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/sample/src/features/containers.ts)
