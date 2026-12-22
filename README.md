# @usex/nestjs-hatchet

## Install

```sh
npm install @usex/nestjs-hatchet
```

Use Node.js 22.12+ and NestJS 11 or 12. Enable `experimentalDecorators` and `emitDecoratorMetadata` in TypeScript. The examples use ESM with `module: "NodeNext"`.

## Run your first task

Run `npm run sample:local -- hello` from this checkout after `npm ci` to start [Hatchet Lite](#local-development-with-docker-compose) and print `{ message: 'Hello, NestJS!' }`.

In your own Nest application, pass the local connection directly to `HatchetModule.forRoot`. This `src/main.ts` reads a token from standard input. The Compose command below supplies it without a dotenv file or exported credentials.

```ts
import 'reflect-metadata';
import { readFileSync } from 'node:fs';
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

const token = readFileSync(0, 'utf8').trim();
if (!token) throw new Error('A local Hatchet token is required');

@Module({
  imports: [
    HatchetModule.forRoot({
      config: { token, host: 'localhost' },
      workers: [{ name: 'hello-worker' }],
    }),
  ],
  providers: [Greetings],
})
class AppModule {}

const app = await NestFactory.createApplicationContext(AppModule);
app.enableShutdownHooks();
const hello = app.get(HatchetRegistry).getTask<{ name: string }, { message: string }>('hello');
console.log(await hello.run({ name: 'NestJS' }));
```

After building your app, run this from the directory containing [compose.yml](compose.yml). Adjust the path to your compiled entry point. Use plaintext transport only for the loopback development engine.

```sh
docker compose up -d --wait
docker compose exec -T hatchet /hatchet-admin token create \
  --config /config --tenant-id 707d0855-80ab-4e1f-a156-f1c4546cbf52 \
  --expiresIn 24h | node dist/main.js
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

The samples pipe a 24-hour token directly from the container to the Nest process. The samples use the loopback addresses in the token. Tests pass a one-hour token and the host and ports reported by Compose through Vitest's in-memory context. No local connection values are read from or exported to the environment.

- `npm run test:local` runs the offline suite and live development engine tests.
- `npm run sample:local -- --once` builds the package and runs the greeting workflow once.
- `npm run sample:local` keeps the worker listening. Restart it to obtain a fresh token.
- `docker compose logs -f hatchet` follows engine and API logs.
- `docker compose down` stops the stack and keeps the database and Hatchet configuration. Adding `--volumes` deletes local runs, credentials and configuration.

## Configure Local and Cloud connections

`HatchetModule.forRoot` and `forRootAsync` accept the same [`HatchetConnectionOptions`](lib/interfaces/hatchet-module-options.interface.ts) under `config`. Pass a token from your application or the local Compose command. The module trims it and rejects blank credentials.

```ts
// Works with both Hatchet Lite and Cloud tokens that include addresses
HatchetModule.forRoot({ config: { token } });
```

To use the same host for gRPC and HTTP, pass a hostname, IPv4 address or IPv6 address without a scheme or port.

```ts
HatchetModule.forRoot({
  config: { token, host: 'localhost', grpcPort: 7077, apiPort: 8888 },
});
```

```ts
// Cloud with a custom retry count and worker health check
HatchetModule.forRoot({
  config: {
    token,
    namespace: 'orders',
    healthcheck: { enabled: true },
    retrier: { maxAttempts: 3 },
    otel: { excludedAttributes: ['input'] },
  },
});
```

Each override changes only the supplied fields. For example, the Cloud worker above uses health check port `8001` and retains the default retry interval and jitter. The module resolves each address in this order.

1. An explicit `host_port` or `api_url` wins for that address.
2. With `host`, the module builds both endpoints using `grpcPort` (default `7077`) and `apiPort` (default `8888`). Loopback hosts use HTTP. Other hosts use HTTPS.
3. Without `host`, the client uses `grpc_broadcast_address` and `server_url` from the token. A port override changes only the corresponding port, preserving separate hosts and the API path. Supply missing addresses directly.

The default `tls_config.tls_strategy` is `none` only when both addresses point to loopback and the API uses HTTP. All other connections default to `tls`. Remote engines require HTTPS and gRPC TLS or mTLS.

| Shared setting | Default |
| --- | --- |
| `namespace` | Empty string |
| `healthcheck` | `{ enabled: false, port: 8001 }` |
| `log_level` | `INFO` |
| `grpc_max_recv_message_length`, `grpc_max_send_message_length` | 4 MiB each |
| `retrier` | `{ maxAttempts: 8, initialInterval: 0.1, maxJitter: 100 }` |
| `otel` | `{ excludedAttributes: [], includeTaskNameInSpanName: false, individualRunSpansForBulkRun: false }` |

**Upgrading from 0.1.0** — If you supplied a partial `config` and relied on the SDK to find a token, pass `config.token` explicitly. Omit the entire `config` object to keep SDK configuration discovery, including environment variables. You can also inject an existing `client`. See the [Cloud test guide](docs/cloud-testing.md) for the opt-in test target.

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
# Run the isolated local suite with extra features enabled.
npm run test:labs
```

The opt-in test registers uniquely named workflows, starts a worker, runs a DAG with a durable sleep, sends an event, executes a batch and creates and deletes a schedule and a cron trigger. Workflow definitions and run history remain in the test tenant.

## Project

This community integration uses the module layout of [nestjs/mcp](https://github.com/nestjs/mcp) and the discovery and scoped dependency patterns of [Nest Bull and BullMQ](https://github.com/nestjs/bull). It targets [Hatchet v1](https://docs.hatchet.run/v1) and the official TypeScript SDK. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [MIT license](LICENSE).
