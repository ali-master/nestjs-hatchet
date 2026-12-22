<p align="center">
  <img src="./assets/logo.svg" alt="NestJS Hatchet" width="104" height="104">
</p>

<h1 align="center">Hatchet for NestJS</h1>

<p align="center">
  Define durable workflows as Nest providers. Queue work from any transport.<br>
  Let Nest start the workers and drain them on shutdown.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@usex/nestjs-hatchet">npm</a> ·
  <a href="#agent-skills">Agent skills</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/README.md">Guides</a> ·
  <a href="docs/api.md">API reference</a> ·
  <a href="sample/README.md">Examples</a> ·
  <a href="https://github.com/ali-master/nestjs-hatchet/releases">Releases</a>
</p>

## Install

```sh
npm install @usex/nestjs-hatchet
```

**Node.js 22.12+** · **NestJS 11 or 12** · **Hatchet TypeScript SDK ^1.52.0** · **ESM**

For the examples, set `"type": "module"` in `package.json` and use TypeScript with `module: "NodeNext"`, `experimentalDecorators: true` and `emitDecoratorMetadata: true`. Install the optional [serverless](docs/serverless.md) and [sandbox](docs/cloud-testing.md#sandboxes) packages only if you use those features.

## Agent skills

Install the four optional [skills.sh](https://skills.sh/docs/cli) skills from your NestJS project. Choose your coding agent when prompted.

```sh
npx skills add ali-master/nestjs-hatchet --skill "nestjs-hatchet*"
```

| Skill | When to use it |
| --- | --- |
| [`nestjs-hatchet`](skills/nestjs-hatchet/SKILL.md) | Configure connections and submit typed runs from a separate API process. |
| [`nestjs-hatchet-workflows`](skills/nestjs-hatchet-workflows/SKILL.md) | Build task graphs, assign workers and configure retries, rate limits and schedules. |
| [`nestjs-hatchet-outbox`](skills/nestjs-hatchet-outbox/SKILL.md) | Enqueue work in a PostgreSQL transaction and recover failed deliveries. |
| [`nestjs-hatchet-testing`](skills/nestjs-hatchet-testing/SKILL.md) | Test handlers offline, inspect workflows and diagnose idle workers. |

To install just one skill for Codex, pass its exact name and agent ID.

```sh
npx skills add ali-master/nestjs-hatchet --skill nestjs-hatchet-workflows --agent codex
```

Try asking your agent to “Use `nestjs-hatchet-workflows` to validate an order, then generate a quote using the validation result.”

To preview the skills in a local checkout of this repository, run `npx skills add ./skills --list`. Remove `--list` to select and install them.

## Quick start

### 1. Define a service

**`src/greetings.service.ts`**

```ts
import { Injectable } from '@nestjs/common';
import { HatchetRegistry, StandaloneTask } from '@usex/nestjs-hatchet';

type GreetingInput = { name: string };
type GreetingResult = { message: string };

@Injectable()
export class GreetingsService {
  constructor(private readonly registry: HatchetRegistry) {}

  @StandaloneTask({ name: 'hello', retries: 2 })
  hello({ name }: GreetingInput): GreetingResult {
    return { message: `Hello, ${name}!` };
  }

  greet(name: string) {
    return this.registry
      .getTask<GreetingInput, GreetingResult>('hello')
      .run({ name });
  }
}
```

### 2. Register the service and worker

**`src/app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { HatchetModule } from '@usex/nestjs-hatchet';
import { GreetingsService } from './greetings.service.js';

@Module({
  imports: [
    HatchetModule.forRoot({
      config: { token: '<your-hatchet-token>' },
      workers: [{ name: 'greetings' }],
    }),
  ],
  providers: [GreetingsService],
})
export class AppModule {}
```

Supply the token from your application's [credential provider](docs/configuration.md#async-configuration). Keep real tokens out of source control. For a local engine, choose [Full or Lite](docs/local-development.md).

After Nest starts, inject `GreetingsService` into a controller or another provider in `AppModule`. Call `await this.greetings.greet('NestJS')` to submit the task and wait for its result. Calling `hello()` directly bypasses Hatchet.

## Choose a connection

```ts
// Use the addresses in a self-hosted or Cloud token.
HatchetModule.forRoot({ config: { token } });

// Supply one host and optional ports.
HatchetModule.forRoot({ config: { token, host: 'localhost', grpcPort: 7077, apiPort: 8888 } });

// Resolve credentials asynchronously through a Nest provider.
HatchetModule.forRootAsync({
  inject: [Secrets],
  useFactory: async (secrets: Secrets) => ({
    config: { token: await secrets.hatchetToken(), retrier: { maxAttempts: 3 } },
  }),
});
```

Use one default root and assign a unique `name` to each [additional connection](docs/configuration.md#multiple-connections). `Secrets` represents a provider available to the factory. Explicit `host_port` and `api_url` take precedence over `host`. Nested overrides preserve the other defaults. [Connection settings and upgrade notes →](docs/configuration.md)

> **Upgrading from 0.1.0?** Pass a nonblank `token` with explicit `config`. Omit `config` entirely to keep SDK discovery, or supply an existing `client`.

## Queue work from a service

An API process can register the root **without `workers`**. Inject `HatchetClient` into a service, controller, resolver or gateway. The named task must be registered by a worker in the same tenant and namespace.

```ts
import { Injectable } from '@nestjs/common';
import { HatchetClient } from '@usex/nestjs-hatchet';

@Injectable()
export class Jobs {
  constructor(private readonly client: HatchetClient) {}

  async enqueue(name: string) {
    const run = await this.client.runNoWait('hello', { name });
    return run.getWorkflowRunId();
  }
}
```

Use `runNoWait` to return an ID immediately. Use `registry.getTask(...).run(input)` when the caller needs the result of a local standalone declaration. For a graph of dependent steps, use `registry.getWorkflow(name)`.

## Start Hatchet locally

| Stack | Start | Dashboard | gRPC |
| --- | --- | --- | --- |
| [Full](compose.yml) | `docker compose up -d --wait` | [localhost:8888](http://localhost:8888) | `localhost:7077` |
| [Lite](compose.lite.yml) | `docker compose -f compose.lite.yml up -d --wait` | [localhost:8889](http://localhost:8889) | `localhost:7078` |

Both stacks have separate data and credentials. If you already ran the original Lite stack, [move its port bindings first](docs/local-development.md#lite-and-existing-installations). See [local setup](docs/local-development.md) for dashboard login, Prometheus, Mailpit and tests.

## Build your workflow

| Goal | Start here | Try it in this repository |
| --- | --- | --- |
| Run a background task | [Standalone tasks](docs/workflows.md) | [Greeting service](sample/src/basic/hello.ts) |
| Pass results between steps | [Task dependencies](docs/workflows.md#task-dependencies) | `npm run sample:local -- --once` |
| Run parallel checks, wait and call a child | [Durable tasks](docs/recipes.md#durable-work-and-child-runs) | `npm run sample:local -- orders` |
| Group runs into a batch | [Batch inputs and outputs](docs/recipes.md#batching) | `npm run sample:local -- batch` |
| Create a scheduled run or cron job | [Triggers](docs/resources.md#manage-triggers) | `npm run sample:local -- schedule` |
| Inspect tenant activity | [Runs, metrics and logs](docs/resources.md) | `npm run sample:local -- overview` |
| Queue a run from GraphQL | [Apollo and Mercurius](sample/graphql/README.md) | `npm run test:graphql` |

## Add task policies

Task policies and typed references are available from [v0.3.0](https://github.com/ali-master/nestjs-hatchet/releases/tag/v0.3.0).

Register the provider in a module with a managed worker. This task shares a tenant quota, retries transient failures and bounds both execution and queue time.

```ts
import { RateLimit, Retry, StandaloneTask, Timeout } from '@usex/nestjs-hatchet';

export class Invoices {
  @RateLimit({ key: 'invoices', limit: 30, duration: 'MINUTE' })
  @Retry(3, { factor: 2, maxSeconds: 30 })
  @Timeout('20s', '2m')
  @StandaloneTask({ name: 'prepare-invoice' })
  prepare(input: { orderId: string }) {
    return { invoiceId: 'inv-' + input.orderId };
  }
}
```

Add `refs: [Invoices.prototype.prepare]` to the root options to inject this task into a producer.

```ts
import { Injectable } from '@nestjs/common';
import { InjectTask, type TaskRef } from '@usex/nestjs-hatchet';
import { Invoices } from './invoices.js';

@Injectable()
export class CheckoutService {
  constructor(
    @InjectTask(Invoices.prototype.prepare)
    private readonly invoice: TaskRef<Invoices['prepare']>,
  ) {}

  async checkout(orderId: string) {
    const run = await this.invoice.runNoWait({ orderId });
    return run.getWorkflowRunId();
  }
}
```

For separate producer and worker codebases, use a [shared workflow contract](docs/features.md#typed-triggers). An API process can omit `workers` entirely.

## Find a feature

| Goal | Start here |
| --- | --- |
| Route work | [Multiple connections](docs/features.md#named-connections) · [Worker placement](docs/features.md#worker-placement-and-injection) · [Labels](docs/features.md#requiresworkerlabels) |
| Control execution | [Concurrency](docs/features.md#concurrency) · [Idempotency](docs/features.md#idempotent) · [Versioning](docs/features.md#workflowversion) · [Rate limits](docs/features.md#rate-limits) |
| Start work automatically | [Events](docs/features.md#event-triggers) · [Cron and intervals](docs/features.md#recurring-work) · [Transactional outbox](docs/features.md#transactional-outbox) |
| Build an API | [Context propagation](docs/features.md#execution-context) · [DTOs](docs/features.md#dto-validation) · [Zod](docs/features.md#zod-validation) · [Streams](docs/features.md#streaming-transports) · [OpenAPI](docs/features.md#openapi) |
| Operate workers | [Lifecycle listeners](docs/features.md#lifecycle-listeners) · [Health](docs/features.md#terminus-health-probes) · [Metrics](docs/features.md#prometheus) · [Tracing](docs/features.md#opentelemetry) · [Autoscaling](docs/features.md#worker-autoscaling) |
| Develop and test | [Nest generators](docs/features.md#nest-schematics) · [Workflow diagrams](docs/features.md#workflow-visualizer) · [Mocks](docs/features.md#mock-clients-and-fake-time) · [Testcontainers](docs/features.md#testcontainers) |

From a checkout with dependencies installed, run the [offline demo](sample/src/features/demo.ts) and inspect the [checkout workflow](sample/src/features/inspect.ts) without a tenant.

```sh
npm run sample:features
node dist/cli/main.js validate sample/dist/features/inspect.js
node dist/cli/main.js graph sample/dist/features/inspect.js html > workflows.html
```

## Developer guides

- [Modules and dependency injection](docs/api.md) · [Worker lifecycle](docs/workers.md) · [Workflow decorators](docs/workflows.md)
- [Retries, rate limits, dynamic DAGs and streams](docs/recipes.md) · [Dashboard operations and permissions](docs/resources.md)
- [Express, Fastify, GraphQL, WebSockets and microservices](docs/nest-platforms.md) · [Signed serverless delivery](docs/serverless.md) · [Sandboxes](docs/cloud-testing.md#sandboxes)
- [Offline tests and troubleshooting](docs/testing.md) · [Local, Labs and opt-in Cloud tests](docs/cloud-testing.md)

## Project

Community integration for [Hatchet v1](https://docs.hatchet.run/v1), built on the official TypeScript SDK. The library follows patterns from [Nest MCP](https://github.com/nestjs/mcp) and [Nest Bull](https://github.com/nestjs/bull).

[Contributing](CONTRIBUTING.md) · [Brand assets](docs/brand.md) · [MIT license](LICENSE)
