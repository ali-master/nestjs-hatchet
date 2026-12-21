# @usex/nestjs-hatchet

Run [Hatchet v1](https://docs.hatchet.run/v1) tasks and workflows as NestJS providers. Nest supplies dependencies, handler execution and worker lifecycle management. The official TypeScript SDK handles registration, scheduling and execution.

This is a community integration. It uses the project layout and configurable module pattern from [nestjs/mcp](https://github.com/nestjs/mcp) and the processor discovery and scoped dependency patterns from [Nest Bull and BullMQ](https://github.com/nestjs/bull).

## Quick start

Use Node.js 22.12 or newer, NestJS 11 or 12, and `@hatchet-dev/typescript-sdk` 1.52.x or a compatible 1.x version. Enable `experimentalDecorators` and `emitDecoratorMetadata` in TypeScript.

### Local development with Docker Compose

Install Docker Compose v2 with support for `--wait`. From the project root, run

```sh
npm ci
docker compose up -d --wait
npm run test:local
npm run sample:local -- --once
```

[compose.yml](compose.yml) runs [Hatchet Lite](https://docs.hatchet.run/self-hosting/hatchet-lite) and PostgreSQL. Open [the dashboard](http://localhost:8888) with the initial local credentials `admin@example.com` and `Admin123!!`. The dashboard and gRPC port `7077` bind to loopback. PostgreSQL stays on the Compose network. Use this configuration for local development only.

Both npm commands start the stack if needed, wait for the health checks and obtain a 24-hour token for the local tenant. The token stays in the child process environment. No changes to `.env` or your shell are required. The tests and the Nest worker run on the host.

- `npm run test:local` runs the full suite including the live engine test.
- `npm run sample:local -- --once` builds the package and runs the greeting workflow once.
- `npm run sample:local` keeps the worker listening. Restart it to obtain a fresh token.
- `docker compose logs -f hatchet` follows engine and API logs.
- `docker compose down` stops the stack and keeps the database and Hatchet configuration. Adding `--volumes` deletes local runs, credentials and configuration.

### Use an existing Hatchet engine

Use a development tenant with worker and run permissions. From this checkout, set `HATCHET_CLIENT_TOKEN` in your shell using the credentials for [your engine](https://docs.hatchet.run/v1/running-locally). Keep tokens out of source control. The SDK reads the process environment. The sample does not load a dotenv file.

```sh
npm ci
npm run build
npm run start:sample -- --once
```

The [sample](sample/src) trims a name in one task, reads that output in another and prints `Hello, NestJS!`. Omit `--once` to keep the worker running. It also handles `user:created` events.

### Install the local package

To install the local build in an existing Nest application, run `npm pack` here and install the resulting tarball in the application.

```sh
npm install /path/to/usex-nestjs-hatchet-0.1.0.tgz @hatchet-dev/typescript-sdk@^1.52.0 zod
```

## Declare a worker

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

## Configuration

Configure one root per application. `forRoot()` creates a producer using the SDK's environment configuration. A worker is created only when listed in `workers`. A decorated workflow without an explicit assignment uses the single configured worker. With several workers, set `worker` on each workflow or standalone task. All workflow names must be unique within the root.

```ts
HatchetModule.forRootAsync({
  isGlobal: true,
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    config: { token: config.getOrThrow<string>('HATCHET_CLIENT_TOKEN') },
    workers: [
      { name: 'orders', slots: 10, durableSlots: 5, readyTimeoutMs: 15_000 },
      { name: 'emails', slots: 3, labels: { region: 'us' } },
    ],
  }),
});
```

This example uses `@nestjs/config`. `useClass` and `useExisting` accept a `HatchetOptionsFactory` with `createHatchetOptions()`. Pass `config`, `options` and `axiosConfig` to forward the arguments of `HatchetClient.init`, or supply a configured `client` for [middleware and authentication](https://docs.hatchet.run/v1/middleware), custom transports or an [embedded engine](https://docs.hatchet.run/v1/embedded). The caller owns an externally supplied client and any sidecar it started.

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

## SDK coverage

| Area | Entry point |
| --- | --- |
| Events, cron, retries, backoff, timeouts, priority, idempotency, rate limits, concurrency, sticky assignment, worker labels, slots, validation | Workflow, task and worker options derived from the SDK |
| [DAGs](https://docs.hatchet.run/v1/directed-acyclic-graphs), conditional steps and hooks | Decorators or a native declaration in `forFeature` |
| [Dynamic DAGs](https://docs.hatchet.run/v1/dynamic-dags), CEL expressions and filters | `client.dynamicDag`, `client.dynamicDags`, `client.cel`, `client.filters` |
| Child runs, cancellation signals, retries, logs, streaming and manual slot release | Native `Context` and `DurableContext` arguments |
| Run control, replay, bulk operations, schedules, cron and events | `client.runs`, `client.runRef`, `client.workflows`, `client.schedules`, `client.crons`, `client.events` |
| Worker administration, tenants, rate limits, webhooks and streams | `client.workers`, `client.tenant`, `client.ratelimits`, `client.webhooks`, `client.streams` |
| Logs, metrics and tracing | `client.logs`, `client.metrics`, SDK OpenTelemetry entry point |
| Other endpoints supported by the installed SDK | `client.api` and `client.admin` |

Use the official SDK imports for condition builders, error classes, enums and optional integrations. Engine version, tenant permissions, optional peers and enabled features determine availability. The package supports Node.js workers and signed serverless handlers. Hosting, tenant entitlements and sandbox provider provisioning are managed separately.

## Cloud and serverless

- Use [HatchetServerlessModule](docs/serverless.md) to expose selected Nest providers through signed HTTP, Fetch or the official platform adapters. Install `@hatchet-dev/serverless@^0.2.1` for this entry point.
- Inject `HatchetEndpoints` from the root module to list, create, read, update and delete endpoint registrations or inspect delivery events.
- Use `registry.getTask<Input, Output>(name)` to retrieve a standalone declaration for `client.dynamicDag()`. Passing a multi-step workflow throws.
- Install `@hatchet-dev/sandbox@^0.1.8` to run a callback in a [temporary sandbox](docs/cloud-testing.md#sandboxes) with automatic cleanup.

Run `npm run test:labs` for an isolated local engine with dynamic DAGs, streams and endpoint management enabled. Use `npm run test:cloud` only with a dedicated test tenant. The [test guide](docs/cloud-testing.md) describes required credentials, optional checks and side effects.

## Worker lifecycle

The registry discovers providers on module initialization. Nest bootstrap waits for [worker readiness](https://docs.hatchet.run/v1/workers). A startup failure stops already-created workers. Enable `app.enableShutdownHooks()` for signal-driven shutdown or await `app.close()`. Nest manages process shutdown with SDK `handleKill: false`. The module does not restart crashed workers.

Set `autoStart: false` to delay startup until `await registry.start()` after module initialization. `await registry.stop()` drains all workers and reports shutdown failures together. Stop is terminal. SDK 1.52 can keep a result listener alive after `run()` completes. The one-shot sample exits explicitly after closing Nest. For a short-lived producer that only queues work, prefer `runNoWait()`.

## Testing

The offline suite uses SDK declarations without a token. In a Nest testing module, configure `autoStart: false` and override `HatchetClient` with `createTestClient()` from `@usex/nestjs-hatchet/testing`. After `app.init()`, call `runTask(registry, workflowName, taskName, input, fakeContext)` to exercise a single handler and its Nest dependencies. This helper does not simulate engine scheduling, retries or replay.

```sh
npm test
# Start the local Compose stack and run all tests.
npm run test:local
# Use a disposable test tenant with HATCHET_CLIENT_TOKEN already set.
HATCHET_LIVE_TEST=1 npm run test:e2e
```

The opt-in test registers uniquely named workflows, starts a worker, runs a DAG with a durable sleep, sends an event, executes a batch and creates and deletes a schedule and a cron trigger. Workflow definitions and run history remain in the test tenant.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and packaging commands.
