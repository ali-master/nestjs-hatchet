# Public API

[Guides](README.md) · [Package exports](../package.json) · [Root source](../lib/index.ts)

## Entry points

| Import path | Use it for | Additional installation |
| --- | --- | --- |
| `@usex/nestjs-hatchet` | Nest registration, workers, decorators, client and resources | Standard [installation](../README.md#install) |
| `@usex/nestjs-hatchet/testing` | [Mocks, clocks, handler execution and disposable servers](testing.md) | `testcontainers` and Docker for disposable servers |
| `@usex/nestjs-hatchet/outbox` | [Transactional delivery](features.md#transactional-outbox) with `HatchetOutbox`, `outboxSchema`, `typeormAdapter`, `prismaAdapter` or `mikroOrmAdapter` | Your PostgreSQL driver or ORM |
| `@usex/nestjs-hatchet/swagger` | [ApiHatchetRun](features.md#openapi) | `@nestjs/swagger` matching Nest |
| `@usex/nestjs-hatchet/inspector` | [inspect and renderGraph](features.md#inspection-cli) | None |
| `@usex/nestjs-hatchet/serverless` | Build signed Fetch handlers or select declarations | `@hatchet-dev/serverless@^0.2.1` |
| `@usex/nestjs-hatchet/serverless/node` | Mount signed requests on a Nest HTTP server | Same serverless peer and your Nest HTTP adapter |
| `@usex/nestjs-hatchet/sandbox` | Manage temporary or persistent workspaces | `@hatchet-dev/sandbox@^0.1.8` |

Package metadata is also exported at `@usex/nestjs-hatchet/package.json`.

## Registration

| Call | Input | Result |
| --- | --- | --- |
| `HatchetModule.forRoot(options?)` | `HatchetModuleRootOptions` | Dynamic module exporting `HatchetClient`, `HatchetRegistry`, `HatchetResources` and `HatchetEndpoints` |
| `HatchetModule.forRootAsync(options)` | `HatchetModuleAsyncOptions` | Same exports after the options provider resolves |
| `HatchetModule.forFeature(options)` | `HatchetFeatureOptions` | Exports a factory-built declaration under `getWorkflowToken(name, connection?)` |

`HatchetModuleOptions` describes the resolved root settings. Both root forms accept the following registration settings outside any async factory.

| Option | Meaning |
| --- | --- |
| `name` | Unique [connection name](configuration.md#multiple-connections). Omit for the default. |
| `refs` | Classes, standalone method references and shared contracts to expose as [typed triggers](features.md#typed-triggers). |
| `workerRefs` | Names for `@InjectWorker`. Inferred from static workers. Set explicitly on async roots. |
| `config` | [HatchetConnectionOptions](configuration.md). Supply a token and optional endpoint, TLS, logging, retry, size, health check and telemetry overrides. |
| `options`, `axiosConfig` | Second and third arguments to `HatchetClient.init`. |
| `client` | Existing SDK instance. Mutually exclusive with `config`, `options` and `axiosConfig`. |
| `workers` | Array of [HatchetWorkerOptions](workers.md). Omit for a producer. |
| `autoStart` | Defaults to true. Set false to defer worker startup. |
| `isGlobal` | Defaults to false. When true, exported providers are visible throughout the Nest application. |

For async configuration, import the modules that export your dependencies. Use `inject` with `useFactory`, or supply `useClass` or `useExisting` implementing `HatchetOptionsFactory.createHatchetOptions()`. The method returns `HatchetModuleOptions` or a promise. See [configuration examples](configuration.md#async-configuration).

The [feature factory](workflows.md#feature-modules-and-native-definitions) receives `imports`, `inject` and `useFactory` plus `name` and optional `worker` and `connection`. Its declaration's name must match `name`. Register the factory once.

## Decorators and types

| Symbol | Options | Scope |
| --- | --- | --- |
| `@Workflow` | `WorkflowOptions` | Provider containing a graph of steps |
| `@Task` | `TaskOptions` | Regular step |
| `@DurableTask` | `DurableTaskOptions` | Step that can suspend and resume |
| `@BatchTask` | `BatchTaskOptions` | Step receiving a map keyed by task run ID |
| `@OnFailure` | `FailureOptions` | Terminal failure handler |
| `@OnSuccess` | `SuccessOptions` | Successful completion handler |
| `@StandaloneTask` | `StandaloneTaskOptions` | Independently callable task |
| `@StandaloneDurableTask` | `StandaloneDurableTaskOptions` | Independently callable durable task |
| `@StandaloneBatchTask` | `StandaloneBatchTaskOptions` | Independently triggered runs grouped into a batch |
| `@InjectHatchet(connection?)` | Connection name | Inject the SDK client |
| `@InjectWorkflow(ref, connection?)` | Feature name, class or contract | Native declaration for a string, typed workflow for a registered reference |
| `@InjectTask(fn, connection?)` | Standalone method | Typed producer with `run` and `runNoWait` |
| `@Worker(name, connection?)`, `@InjectWorker(name, connection?)` | Worker name | [Placement or lazy worker reference](features.md#worker-placement-and-injection) |
| `@Retry`, `@Timeout`, `@RateLimit`, `@RequiresWorkerLabels` | [Execution policies](features.md#retry) | Task methods |
| `@Concurrency`, `@Idempotent`, `@WorkflowVersion` | [Workflow settings](features.md#concurrency) | Workflow class or standalone method. Concurrency also supports steps. |
| `@Cron`, `@Every`, `@OnEvent` | [Native triggers](features.md#recurring-work) | Standalone methods |
| `@ValidateTask` | Input schema and optional result schema | [Handler boundary](features.md#zod-validation) |
| `@OnHatchetEvent(...kinds)` | [Lifecycle listeners](features.md#lifecycle-listeners) | Singleton providers |

Step decorators use the method as `fn`. Step names default to the method name. Standalone declarations require a name. The library re-exports the SDK types `Context`, `DurableContext` and `Worker`. [Workflow examples](workflows.md) show how these values reach the handler.

## Injected services

| Service | Public operations |
| --- | --- |
| `HatchetExecutionContext` | `run(metadata, callback)`, `options(opts?, keys?)` and accessors for the current [request or task](features.md#execution-context). |
| `HatchetStreams` | [observe, topic, sse and subscription](features.md#streaming-transports) for transient output and durable events. |
| `HatchetHealthIndicator` | [liveness, checkConnection and checkWorker](features.md#terminus-health-probes). |
| `HatchetRegistry` | `describe()`, `workerState(name)`, `getWorkflow(name)`, `getTask(name)`, `getWorker(name)`, `start()` and `stop()`. Nest calls `onModuleInit`, `onApplicationBootstrap` and `onModuleDestroy`. See [lifecycle](workers.md). |
| `HatchetResources` | [Dashboard clients and operations](resources.md#method-reference) including `overview` and `deleteRateLimit`. |
| `HatchetEndpoints` | `list`, `get`, `create`, `update`, `events` and `delete` for [registered deployments](serverless.md#register-a-deployment). Also available at `resources.endpoints`. |
| `HatchetClient` | The configured official SDK instance. See the [native client](#native-client) below. |

`HATCHET_CONTEXT_TYPE` is the Nest execution context string `hatchet`. Check it in cross-transport guards and interceptors before accessing transport-specific arguments. `HATCHET_MODULE_OPTIONS` identifies the internal root options provider, useful for overrides in Nest tests. It is not a public provider exported from the root module. Use `getWorkflowToken(name)` when resolving or overriding native feature declarations programmatically.

Register [HatchetLogger](features.md#structured-logs), [HatchetMetrics](features.md#prometheus) and [HatchetAutoscaler](features.md#worker-autoscaling) as application providers with the dependencies shown in the examples. Apply [HatchetTraceInterceptor](features.md#opentelemetry) and [HatchetExceptionFilter](features.md#http-errors) at the appropriate handler boundary.

## Native client

Inject `HatchetClient` to use the official SDK directly. The integration does not wrap every generated REST method. Consult the installed SDK types for version-specific request shapes.

| Task | SDK members |
| --- | --- |
| Define work | `workflow`, `task`, `durableTask`, `batchTask`, `dynamicDag`, `dynamicDags` |
| Submit and follow runs | `runNoWait`, `run`, `runAndWait`, `runRef`, `runs`, `tasks` |
| Trigger and observe | `events`, `schedules`, `crons`, `webhooks`, `streams`, `logs`, `metrics` |
| Manage resources | `workflows`, `workers`, `ratelimits`, `filters`, `tenant`, `sandbox` |
| Configure or inspect | `withMiddleware`, `withAuth`, `cel`, `getEngineVersion`, `tenantId`, `config`, `logger` |
| Access lower-level clients | `api`, `admin`, `worker`, `dispatcher`, `listener`, `durableListener`, `transport` |
| Existing SDK compatibility members | `v0`, `event`, `cron`, `scheduled`, `schedule` |

The SDK spelling is `client.ratelimits`. The Nest facade uses `resources.rateLimits`. A worker created manually with `client.worker` is outside the registry's shutdown management. Never log the full client configuration because it contains credentials.

## Optional exports

- [Testing](testing.md) — `createTestClient()` provides offline declarations. `runTask(registry, workflow, task, input, context)` invokes one regular, durable or batch handler.
- [Serverless](serverless.md) — `HatchetServerlessModule` provides `HatchetServerless`. `select(names)` returns declarations. `handler(options: HatchetHandlerOptions)` builds a Fetch handler. `mountHatchet(app, options: HatchetNodeOptions)` attaches the Node listener.
- [Sandbox](cloud-testing.md#sandboxes) — `HatchetSandbox.run(options: SandboxOpts, operation)` provides a `Sandbox` to the callback. `workspaces` exposes the native workspace client.
