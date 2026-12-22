# @usex/nestjs-hatchet

## Install

Use Node.js 22.12+ and a NestJS 11 or 12 application. From this checkout, install dependencies and build the package tarball.

```sh
npm ci
npm pack
```

In your Nest application, install the tarball and its SDK peers. Use the filename printed by `npm pack`.

```sh
npm install /path/to/usex-nestjs-hatchet-0.1.0.tgz @hatchet-dev/typescript-sdk@^1.52.0 zod
```

Use TypeScript with `experimentalDecorators` and `emitDecoratorMetadata` enabled. The examples use ESM with `module: "NodeNext"`.

## Run your first task

To try it directly in this checkout, run the following command with Docker Compose v2 available. It starts Hatchet, runs one Nest task and prints `{ message: 'Hello, NestJS!' }`. No account or environment file is required.

```sh
npm run sample:local -- hello
```

For an existing engine, set `HATCHET_CLIENT_TOKEN` in your environment. Put this in `src/main.ts` to start a worker and call its task from the same process.

```ts
import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { HatchetModule, HatchetRegistry, StandaloneTask } from '@usex/nestjs-hatchet';

@Injectable()
class Greetings {
  @StandaloneTask({ name: 'hello' })
  hello({ name }: { name: string }) {
    return { message: `Hello, ${name}!` };
  }
}

@Module({
  imports: [HatchetModule.forRoot({ workers: [{ name: 'hello-worker' }] })],
  providers: [Greetings],
})
class AppModule {}

const app = await NestFactory.createApplicationContext(AppModule);
app.enableShutdownHooks();
const hello = app.get(HatchetRegistry).getTask<{ name: string }, { message: string }>('hello');
console.log(await hello.run({ name: 'NestJS' }));
```

Nest waits for the worker to register before returning the application context. The worker stays available for more calls until you press Ctrl+C. See the [one-shot runner](sample/src/main.ts) for explicit shutdown.

## Examples

Run these commands from the repository root after `npm ci`. Each command selects one module. The [sample guide](sample/README.md) explains the inputs, expected output and side effects.

| Level | Command | What to look for |
| --- | --- | --- |
| Basic | `npm run sample:local -- hello` | [One standalone task](sample/src/basic/hello.ts) |
| Basic | `npm run sample:local -- overview` | [Read-only tenant summary](sample/src/basic/overview.ts) without a worker |
| Intermediate | `npm run sample:local -- --once` | [A two-step greeting](sample/src/greeting.workflow.ts) with an injected provider |
| Intermediate | `npm run sample:local -- schedule` | [One-off and recurring triggers](sample/src/advanced/scheduling.ts) with cleanup |
| Advanced | `npm run sample:local -- batch` | [Three requests in a batch](sample/src/advanced/batch.ts) with one result per input |
| Advanced | `npm run sample:local -- orders` | [Parallel checks, durable sleep and a child run](sample/src/advanced/orders.ts) |
| Advanced | `npm run test:graphql` | [GraphQL resolver and local API](sample/graphql/README.md) with Apollo or Mercurius |
| Advanced | `npm run sample:serverless` | [Signed HTTP endpoint](sample/src/serverless.ts) with [separate setup](docs/serverless.md) |

## NestJS compatibility

Use the same injected services in REST controllers, GraphQL resolvers, WebSocket gateways, microservices and standalone workers on NestJS 11 and 12. The worker module has no HTTP adapter dependency.

- **Express and Fastify** support JSON routes and [signed Hatchet endpoints](docs/serverless.md) on the same server. Use `npm run sample:serverless -- --fastify` for the Fastify example.
- **GraphQL** supports Apollo on Express or Fastify and Mercurius on Fastify. The [runnable example](sample/graphql/README.md) submits a workflow with a mutation and reads its status with a query.
- **WebSockets and microservices** use Nest's own gateway and message decorators. See [platform configuration and tested transports](docs/nest-platforms.md) for request scope and hybrid apps.

## Use Hatchet from a Nest service

Register `HatchetModule.forRoot()` without workers to build a producer or a monitoring service. Inject `HatchetClient` for the full TypeScript SDK and `HatchetResources` for the dashboard operations. Both share the same configured client and credentials.

```ts
import { Injectable } from '@nestjs/common';
import { HatchetClient, HatchetResources } from '@usex/nestjs-hatchet';

@Injectable()
export class Jobs {
  constructor(
    private readonly client: HatchetClient,
    private readonly resources: HatchetResources,
  ) {}

  async enqueue(name: string) {
    const run = await this.client.runNoWait('hello', { name });
    return run.getWorkflowRunId();
  }

  lastHour() {
    const since = new Date(Date.now() - 3_600_000).toISOString();
    return this.resources.overview({ since });
  }
}
```

The producer targets a task already registered by a worker. For a task declared in this application, `HatchetRegistry.getTask` gives you the local declaration. Use `getWorkflow` for a multi-step workflow.

## Dashboard API

Each entry below starts at an injected `HatchetResources` instance. [Resource examples and authorization](docs/resources.md) cover request options, tenant selection and cleanup.

| Hatchet area | Operations |
| --- | --- |
| Overview | `overview({ since })` returns task status counts and current queue metrics. `metrics` exposes detailed queries. |
| Runs | `runs.list`, `runs.get`, `runs.cancel`, `runs.replay`, `activity.timings`, `activity.trace` |
| Events | `events.push`, `events.bulkPush`, `events.list`, `activity.event`, `activity.eventKeys`, `triggers.replayEvents` |
| Logs | `logs.list(taskRunId)` for one task, `activity.logs` and `activity.logMetrics` across the tenant |
| Streams | `streams.publish`, `streams.events`, `streams.subscribe`, `streams.reset`, `activity.topics` |
| Scheduled Runs | `schedules.create`, `update`, `get`, `list`, `delete`, bulk operations and `triggers.triggerSchedule` |
| Cron Jobs | `crons.create`, `get`, `list`, `delete`, `triggers.updateCron` and `triggers.triggerCron` |
| Webhooks | `webhooks` for registration and updates, `triggers.receiveWebhook` for authenticated delivery |
| Workers | `workers.list`, `get`, `pause` and `unpause` |
| Endpoints | `endpoints` for registration, health, updates, delivery events and removal |
| Sandboxes | `sandboxes` for provider management, [HatchetSandbox](docs/cloud-testing.md#sandboxes) for live workspaces |
| Workflows | `workflows` for definitions and pause controls, `activity.workflowVersion`, `activity.workflowMetrics` and `activity.workerCount` |
| Rate Limits | `rateLimits.upsert`, `pause`, `list` and `deleteRateLimit(key)` |
| Filters | `filters.create`, `get`, `list`, `update` and `delete` |
| Settings | `settings` for limits, entitlements, alerts, roles, members, invites, tokens and notification integrations |
| Tenants | `tenants.current`, `update`, `memberships`, `create`, `invitations`, `accept` and `reject` |

[Hatchet permissions](https://docs.hatchet.run/v1/api-tokens) apply to every operation. Some routes require a signed-in user session. Sandbox execution requires a configured provider. Available features depend on the engine version and tenant entitlements.

## Configure workflows

See the [workflow guide](docs/workflows.md) for all decorators, task dependencies, dependency injection, request scope, async configuration, multiple workers and native declarations in feature modules.

- Use `@Workflow` with `@Task`, `@DurableTask` or `@BatchTask` for a DAG. Add `@OnFailure` and `@OnSuccess` handlers for workflow outcomes.
- Pass SDK options directly for retries, backoff, timeouts, concurrency, priorities, event triggers, rate limits and labels.
- Use `Context` and `DurableContext` for task logs, child runs, streaming, cancellation and durable waits.
- Inject `HatchetClient` to compose dynamic DAGs, debug CEL with `client.cel` or call `client.api` and `client.admin` directly.

## Local development with Docker Compose

Install Docker Compose v2 with support for `--wait`. From the project root, run

```sh
npm ci
docker compose up -d --wait
npm run test:local
npm run sample:local -- --once
```

[compose.yml](compose.yml) runs [Hatchet Lite](https://docs.hatchet.run/self-hosting/hatchet-lite) and PostgreSQL. Open [the dashboard](http://localhost:8888) with the initial local credentials `admin@example.com` and `Admin123!!`. The dashboard and gRPC port `7077` bind to loopback. PostgreSQL stays on the Compose network. Use this configuration for local development only.

The test and sample commands start the stack if needed, wait for the health checks and obtain a 24-hour token for the local tenant. The token stays in the child process environment. No changes to `.env` or your shell are required. The tests and the Nest worker run on the host.

- `npm run test:local` runs the offline suite and live development engine tests.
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

The [greeting sample](sample/src/greeting.workflow.ts) trims a name in one task, reads that output in another and prints `Hello, NestJS!`. Omit `--once` to keep the worker running. It also handles `user:created` events.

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

## Project

This community integration uses the module layout of [nestjs/mcp](https://github.com/nestjs/mcp) and the discovery and scoped dependency patterns of [Nest Bull and BullMQ](https://github.com/nestjs/bull). It targets [Hatchet v1](https://docs.hatchet.run/v1) and the official TypeScript SDK. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [MIT license](LICENSE).
