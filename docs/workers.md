# Workers and lifecycle

A producer calls Hatchet. A worker executes the registered code. Both roles can share one Nest process, or you can scale them separately. Use the same tenant, namespace and workflow names on both sides.

## Register workers

- **No workers** — submit by name with `HatchetClient`, or inspect a tenant with `HatchetResources`. No worker connection is opened.
- **One worker** — Nest assigns discovered declarations to that worker unless they name a different one. An unknown assignment fails startup.
- **Several workers** — specify `worker` on every discovered `@Workflow`, standalone decorator and `forFeature` registration. Each configured worker must own at least one declaration.

```ts
import { Injectable, Module } from '@nestjs/common';
import { HatchetModule, StandaloneTask } from '@usex/nestjs-hatchet';

@Injectable()
class Tasks {
  @StandaloneTask({ name: 'price', worker: 'checkout' })
  price({ cents }: { cents: number }) {
    return { cents };
  }

  @StandaloneTask({ name: 'receipt', worker: 'mail' })
  receipt({ id }: { id: string }) {
    return { subject: `Order ${id}` };
  }
}

@Module({
  imports: [
    HatchetModule.forRoot({
      config: { token },
      workers: [
        { name: 'checkout', slots: 8, readyTimeoutMs: 30_000 },
        { name: 'mail', slots: 2, labels: { region: 'us' } },
      ],
    }),
  ],
  providers: [Tasks],
})
export class WorkerModule {}
```

Here `token` comes from your application. `HatchetWorkerOptions` accepts the SDK's worker options except `handleKill`. Set `slots` for regular tasks and `durableSlots` for durable work. Reserve enough regular capacity to execute children while parents wait. Use `labels` for worker selection. Pass existing native declarations in the worker's `workflows` array once. Avoid registering the same name through a decorator or feature as well.

## Startup and shutdown

1. **Module initialization.** The registry indexes declarations, verifies names and validates worker assignments. Look up local declarations after `app.init()` or `createApplicationContext()` resolves.
2. **Bootstrap.** The registry starts workers in order and waits for each SDK readiness signal. Set `readyTimeoutMs` to a positive finite number of milliseconds or leave it to the SDK. A failure during startup rolls back the group.
3. **Operation.** `registry.getWorker(name)` returns the running SDK worker. It throws for missing or stopped workers. A worker that exits unexpectedly is not restarted by this library. Use a supervisor for recovery.
4. **Shutdown.** Enable `app.enableShutdownHooks()` for signal-driven shutdown. In tests or managed processes, `await app.close()`. Nest owns signal handling and passes `handleKill: false` to the SDK.

Monitor the registry with [lifecycle listeners](features.md#lifecycle-listeners). Worker creation, readiness, unexpected exit and shutdown failures emit `worker.error` with the worker name and connection. Listener failures are logged separately. Keep listeners short, because startup and shutdown await their completion. Use [Terminus probes](features.md#terminus-health-probes) for readiness and [the scaling example](features.md#worker-autoscaling) to connect deployment-specific replica controls.

## Start manually

Set `autoStart: false` on the root registration. After initialization, resolve `HatchetRegistry` from the app.

```ts
const registry = app.get(HatchetRegistry);
await registry.start();
const worker = registry.getWorker('checkout');
await worker.pause();
await worker.unpause();
```

Concurrent starts share a readiness promise. Use pause and unpause to suspend work temporarily. `await registry.stop()` drains all managed workers and reports multiple failures as an `AggregateError`. Stopping is terminal. Create a new Nest context to start again.

The SDK's result listener can keep a CLI alive after `run()` completes. The [one-shot sample](../sample/src/main.ts) closes Nest before exiting. Keep a server process alive and use `runNoWait` for requests that only need a run ID.

[Registration options](api.md#registration) · [Workflow guide](workflows.md) · [Troubleshooting](testing.md#troubleshooting)
