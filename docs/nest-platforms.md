# NestJS platforms

Import `HatchetModule.forRoot()` once in a producer application. Add `workers` only in processes that should execute workflows. Export the configured module from a shared module or use `isGlobal: true` if other Nest modules need the providers.

| Application | Integration | Verification |
| --- | --- | --- |
| REST on Express or Fastify | Inject `HatchetClient` or `HatchetResources` in a controller or service | JSON POST alongside signed Hatchet routes |
| GraphQL on Express | Inject the same providers in a resolver | Apollo query and mutation |
| GraphQL on Fastify | Select a compatible driver via `GraphQLModule` | Apollo and Mercurius query and mutation |
| WebSocket gateway | Call a producer from `@SubscribeMessage` | Nest `WsAdapter` on both HTTP adapters |
| Microservice | Call a producer from `@MessagePattern` or `@EventPattern` | Nest TCP request and reply without an HTTP server |
| Standalone application | Use `NestFactory.createApplicationContext` | [Worker, batch and durable examples](../sample/README.md) |
| Signed operator delivery | Mount on an HTTP application before initialization | [Express and Fastify serverless tests](../tests/node-endpoint.e2e.spec.ts) |

## Producers and background tasks

Use a normal injectable service to separate application input handling from workflow execution.

```ts
import { Injectable } from '@nestjs/common';
import { HatchetClient } from '@usex/nestjs-hatchet';

@Injectable()
export class GreetingsProducer {
  constructor(private readonly client: HatchetClient) {}

  async enqueue(name: string) {
    const run = await this.client.runNoWait('greeting', { name });
    return run.getWorkflowRunId();
  }
}
```

Register `GreetingsProducer` in `providers`. Call `enqueue` from a controller, resolver, gateway, message handler or scheduled Nest service. The [GraphQL sample](../sample/graphql/README.md) and [transport tests](../tests/transports.e2e.spec.ts) show the concrete registration and request paths. Other message transports such as Redis, RMQ, Kafka, NATS and gRPC use Nest's own adapters. Their brokers, acknowledgement behavior and retry policies were not exercised here.

A worker can run long after the original request has ended. Pass validated business identifiers in the workflow input. Authenticate the caller and authorize each operation before enqueueing work. Avoid serializing request objects, sockets, session cookies or GraphQL context.

Inside a task, `ExecutionContext.getType()` returns `hatchet`. Check the context type before applying transport-specific logic in shared guards and interceptors. A request-scoped task receives a fresh `REQUEST` object containing `input` and `context`. Read SDK task state through the handler's second argument. See [workflow configuration](workflows.md).

## Sharing an HTTP server

Only inbound [signed serverless calls](serverless.md) require `mountHatchet`. Use a separate base path such as `/hatchet` alongside `/graphql`, REST routes and gateway paths. The Node listener handles its own path independently of `app.setGlobalPrefix()`. Reserve the full path in the proxy configuration.

Use separate upgrade paths for a gateway and the durable Hatchet relay. Other upgrade handlers must leave unmatched sockets alone. Set `durable: false` if this endpoint only serves ordinary tasks. Standalone applications and TCP microservices can use all worker and producer APIs without mounting HTTP routes.
