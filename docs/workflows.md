# Workflows and configuration

## Task dependencies

Register a standalone task to react to an event. Group steps in a workflow when one step needs another step's result. The example runs `normalize` before `greet` and passes the normalized name through `parentOutput`. It assumes the SDK can discover its credentials. For an explicit token, add [`config: { token }`](configuration.md) next to `workers`.

```ts
import { Injectable, Module } from '@nestjs/common';
import {
  HatchetModule, StandaloneTask, Task, Workflow, type Context,
} from '@usex/nestjs-hatchet';

type Input = { name: string };

@Injectable()
class Greetings {
  @StandaloneTask({ name: 'say-hello', on: { event: 'user:created' }, retries: 2 })
  hello({ name }: Input) {
    return { message: `Hello, ${name}!` };
  }
}

@Workflow({ name: 'greeting', taskDefaults: { retries: 2 } })
class GreetingWorkflow {
  constructor(private readonly greetings: Greetings) {}

  @Task()
  normalize({ name }: Input) {
    return { name: name.trim() };
  }

  @Task({ parents: ['normalize'] })
  async greet(_input: Input, ctx: Context<Input>) {
    return this.greetings.hello(await ctx.parentOutput<Input>('normalize'));
  }
}

@Module({
  imports: [HatchetModule.forRoot({ workers: [{ name: 'greetings', slots: 5 }] })],
  providers: [Greetings, GreetingWorkflow],
})
export class AppModule {}
```

Register classes in `providers`. Use instance methods with the signature `(input, context)`. Names default to method names for DAG steps. Use explicit stable names when other tasks depend on them. Parent references use the registered task names and can point to methods declared later.

The call to `this.greetings.hello(...)` is an ordinary method call. For a separately tracked child, use [`ctx.runChild`](recipes.md#durable-work-and-child-runs). A graph must have at least one regular, durable or batch task. Discovery rejects duplicate steps, missing or repeated parents, cycles and duplicate outcome handlers.

## Decorators

See the [policy recipes](features.md#retry) for retries, timeouts, concurrency, placement, idempotency, rate limits and triggers. Use [typed injection](features.md#typed-triggers) to trigger work from a separate service.

| Decorator | Purpose |
| --- | --- |
| `@Workflow` | Define a DAG with the SDK's `CreateWorkflowOpts` and an optional worker name |
| `@Task` | Run a step with optional parents, conditions, retries and scheduling constraints |
| `@DurableTask` | Receive `DurableContext<Input>` for durable sleeps, event waits, child workflows and eviction |
| `@BatchTask` | Process inputs keyed by task run ID, with a matching output map or `broadcastOutput` |
| `@OnFailure` and `@OnSuccess` | Register one handler of each kind per workflow |
| `@StandaloneTask`, `@StandaloneDurableTask` and `@StandaloneBatchTask` | Declare named workflows directly on provider methods |
| `@InjectHatchet()` | Inject the same SDK instance as the `HatchetClient` class token |
| `@InjectWorkflow(name)` | Inject a native declaration exported by `forFeature` |

The SDK handles [batch output validation](https://docs.hatchet.run/v1/batch-tasks) and [durable replay](https://docs.hatchet.run/v1/durable-tasks). Design external side effects to tolerate retries. Nest guards, pipes, interceptors and exception filters run with context type `hatchet`. A filter that returns a value can turn a failure into a successful task result. Request-scoped dependencies receive `{ input, context }` through the Nest `REQUEST` token for each invocation.

## Outcomes and request scope

Use `@OnFailure()` for terminal failures after retries, and `@OnSuccess()` after the regular steps succeed. Give each callback a distinct method and keep side effects safe to repeat. The [orders fixture](../tests/fixtures/tasks.ts) combines both callbacks with a guard, a pipe, a batch step and an injected formatter.

Guards can check `ctx.getType<string>() === HATCHET_CONTEXT_TYPE` before reading the input at argument 0 and the task context at argument 1. The request belongs to one task invocation. It does not carry the original API caller's HTTP session. Include the validated identifiers required by the worker in the workflow input.

The [request-scoped fixture](../tests/fixtures/tasks.ts) uses `Scope.REQUEST` on a provider. The [offline tests](../tests/workflow.e2e.spec.ts) invoke it concurrently and check that each call receives a separate instance.

## Configuration

Configure one root per [connection](configuration.md#multiple-connections). Pass `config` at initialization. Omit `workers` for a producer-only application. A worker is created only when listed in `workers`. A decorated workflow without an explicit assignment uses the single configured worker. With several workers, set `worker` on each workflow or standalone task. All workflow names must be unique within the root.

```ts
HatchetModule.forRootAsync({
  isGlobal: true,
  useFactory: async () => ({
    config: { token: await readLocalToken() },
    workers: [
      { name: 'orders', slots: 10, durableSlots: 5, readyTimeoutMs: 15_000 },
      { name: 'emails', slots: 3, labels: { region: 'us' } },
    ],
  }),
});
```

Supply your own `readLocalToken()` function to return a token from a trusted source. The [local examples](../sample/src/local.ts) read the token from standard input. `useClass` and `useExisting` accept a `HatchetOptionsFactory` with `createHatchetOptions()`. Pass `config`, `options` and `axiosConfig` to forward the arguments of `HatchetClient.init`, or supply a configured `client` for [middleware and authentication](https://docs.hatchet.run/v1/middleware), custom transports or an [embedded engine](https://docs.hatchet.run/v1/embedded). The caller owns an externally supplied client and any sidecar it started.

## Produce and manage work

Inject `HatchetClient` to call the SDK from any provider. A producer in a separate process can trigger named workflows without importing worker classes.

```ts
import { Injectable } from '@nestjs/common';
import { HatchetClient, HatchetRegistry } from '@usex/nestjs-hatchet';

@Injectable()
export class Producer {
  constructor(
    private readonly client: HatchetClient,
    private readonly registry: HatchetRegistry,
  ) {}

  async enqueue(name: string) {
    const run = await this.client.runNoWait('greeting', { name });
    return run.getWorkflowRunId();
  }

  publish(name: string): ReturnType<HatchetClient['events']['push']> {
    return this.client.events.push('user:created', { name });
  }

  // This method needs the local greeting declaration after app.init().
  schedule(name: string, at: Date): ReturnType<HatchetClient['schedules']['create']> {
    return this.registry.getWorkflow('greeting').schedule(at, { name });
  }
}
```

`getWorkflow<Input, Output>(name)` returns the original declaration, including `run`, `runNoWait`, `runMany`, `schedule` and `cron`. Supply the actual input and output types of that declaration. `getWorker(name)` returns the SDK worker with pause, resume via `unpause` and label management.

## Feature modules and native definitions

Use `forFeature` to create an SDK declaration with Nest dependencies and export its injection token. This example assumes a global root with one worker. For a non-global root, import a module that re-exports `HatchetModule` via the feature's `imports`.

```ts
import { Injectable, Module } from '@nestjs/common';
import { HatchetClient, HatchetModule, InjectWorkflow } from '@usex/nestjs-hatchet';

function createDouble(client: HatchetClient) {
  return client.task({
    name: 'double',
    fn: ({ n }: { n: number }) => ({ value: n * 2 }),
  });
}

@Injectable()
class Calculator {
  constructor(@InjectWorkflow('double') readonly double: ReturnType<typeof createDouble>) {}
}

@Module({
  imports: [HatchetModule.forFeature({
    name: 'double',
    inject: [HatchetClient],
    useFactory: createDouble,
  })],
  providers: [Calculator],
})
export class CalculatorModule {}
```

Factories can be asynchronous. If definitions already exist, pass them directly in `workers: [{ name, workflows: [...] }]`. Register each declaration once.
