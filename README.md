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

Pick **one** root per application. `Secrets` represents a provider available to the factory. Explicit `host_port` and `api_url` take precedence over `host`. Nested overrides preserve the other defaults. [Connection settings and upgrade notes →](docs/configuration.md)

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

## Developer guides

- [Modules and dependency injection](docs/api.md) · [Worker lifecycle](docs/workers.md) · [Workflow decorators](docs/workflows.md)
- [Retries, rate limits, dynamic DAGs and streams](docs/recipes.md) · [Dashboard operations and permissions](docs/resources.md)
- [Express, Fastify, GraphQL, WebSockets and microservices](docs/nest-platforms.md) · [Signed serverless delivery](docs/serverless.md) · [Sandboxes](docs/cloud-testing.md#sandboxes)
- [Offline tests and troubleshooting](docs/testing.md) · [Local, Labs and opt-in Cloud tests](docs/cloud-testing.md)

## Project

Community integration for [Hatchet v1](https://docs.hatchet.run/v1), built on the official TypeScript SDK. The library follows patterns from [Nest MCP](https://github.com/nestjs/mcp) and [Nest Bull](https://github.com/nestjs/bull).

[Contributing](CONTRIBUTING.md) · [Brand assets](docs/brand.md) · [MIT license](LICENSE)
