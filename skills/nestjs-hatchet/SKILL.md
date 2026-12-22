---
name: nestjs-hatchet
description: "Set up @usex/nestjs-hatchet in a NestJS application. Use for HatchetModule configuration, named tenants, typed producers, or separating API and worker processes."
---

# Connect NestJS to Hatchet

Check the consuming application's package versions, existing Nest modules and process entry points. The examples target `@usex/nestjs-hatchet` 0.3.0, NestJS 11/12 and Node 22.12+. Use the installed package's public types for other versions. Install a missing dependency with the project's package manager (`npm install @usex/nestjs-hatchet` for npm). Keep decorator metadata enabled.

## Choose where work runs

- **API only** — Omit `workers`. Inject `HatchetClient` to submit by name, or register `refs` for typed calls. Return the run ID for asynchronous HTTP or GraphQL endpoints.
- **Worker** — Register decorated classes in Nest `providers` and configure `workers`. Enable Nest shutdown hooks for long-lived processes. An HTTP server is optional.
- **Combined** — Reuse one root per connection. Use `HatchetRegistry.getTask(name)` after initialization for a locally discovered standalone task. Keep native SDK declarations in `forFeature` when the app already uses them.

## Connect a producer without loading worker code

Share a lightweight contract between deployables. The example assumes a workflow named `invoice` with a step named `render`. Use the step names from the deployed workflow as result keys.

```ts
import { Injectable, Module } from '@nestjs/common';
import {
  HatchetModule, InjectWorkflow, workflowContract, type WorkflowRef,
} from '@usex/nestjs-hatchet';

export const invoice = workflowContract<
  { orderId: string }, { render: { url: string } }
>('invoice');

@Injectable()
export class InvoiceQueue {
  constructor(
    @InjectWorkflow(invoice)
    private readonly workflow: WorkflowRef<typeof invoice>,
  ) {}

  async enqueue(orderId: string) {
    const run = await this.workflow.runNoWait({ orderId });
    return run.getWorkflowRunId();
  }
}

@Module({})
export class BillingModule {
  static register(token: string) {
    return {
      module: BillingModule,
      imports: [HatchetModule.forRoot({ config: { token }, refs: [invoice] })],
      providers: [InvoiceQueue],
      exports: [InvoiceQueue],
    };
  }
}
```

Import `BillingModule.register(token)` where the queue is consumed. In a shared codebase, a standalone decorated method can instead be registered in `refs` and injected with `@InjectTask(Jobs.prototype.send)` and `TaskRef<Jobs['send']>`. A string passed to `@InjectWorkflow` selects a native `forFeature` declaration.

## Resolve connection problems

1. Obtain the token from the application's credential provider. Pass it under `config` at initialization. Keep credentials out of generated source, logs and examples. An existing SDK instance goes in `client` alone.
2. Use token-provided addresses for Cloud. For a local engine supply `config: { token, host, grpcPort, apiPort }`. The host is a hostname or IP without a scheme. Explicit `host_port` and `api_url` override derived addresses. Preserve TLS for remote hosts.
3. For multiple roots, put a unique `name` on each additional root. Match it on declarations via `connection` and on injections via `@InjectHatchet(name)` or `@InjectWorkflow(invoice, name)`. With `forRootAsync`, keep `name`, `refs` and `workerRefs` alongside `useFactory`. Return connection settings from the factory.
4. Check that the producer and worker agree on tenant, namespace and workflow name. Pass only needed identity metadata across processes and authorize access in the consuming service.

Verify the Nest module resolves the queue and a mocked submission receives the expected name and input. Type-check both deployables when the contract changes.

[Connection settings](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/docs/configuration.md) · [Typed triggers](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/docs/features.md#typed-triggers)
