# Public API

[Guides](README.md) · [Package exports](../package.json) · [Root source](../lib/index.ts)

## Entry points

| Import path | Use it for | Additional installation |
| --- | --- | --- |
| `@usex/nestjs-hatchet` | Nest registration, workers, decorators, client and resources | Standard [installation](../README.md#install) |
| `@usex/nestjs-hatchet/testing` | Run a decorated handler with a supplied context | `@nestjs/testing` matching your application for the example |
| `@usex/nestjs-hatchet/serverless` | Build signed Fetch handlers or select declarations | `@hatchet-dev/serverless@^0.2.1` |
| `@usex/nestjs-hatchet/serverless/node` | Mount signed requests on a Nest HTTP server | Same serverless peer and your Nest HTTP adapter |
| `@usex/nestjs-hatchet/sandbox` | Manage temporary or persistent workspaces | `@hatchet-dev/sandbox@^0.1.8` |

Package metadata is also exported at `@usex/nestjs-hatchet/package.json`.

## Registration

| Call | Input | Result |
| --- | --- | --- |
| `HatchetModule.forRoot(options?)` | `HatchetModuleRootOptions` | Dynamic module exporting `HatchetClient`, `HatchetRegistry`, `HatchetResources` and `HatchetEndpoints` |
| `HatchetModule.forRootAsync(options)` | `HatchetModuleAsyncOptions` | Same exports after the options provider resolves |
| `HatchetModule.forFeature(options)` | `HatchetFeatureOptions` | Exports a factory-built declaration under `getWorkflowToken(name)` |

`HatchetModuleOptions` describes the resolved root settings. `HatchetModuleRootOptions` adds `isGlobal`. Both root forms accept `isGlobal` at the registration level.

| Option | Meaning |
| --- | --- |
| `config` | [HatchetConnectionOptions](configuration.md). Supply a token and optional endpoint, TLS, logging, retry, size, health check and telemetry overrides. |
| `options`, `axiosConfig` | Second and third arguments to `HatchetClient.init`. |
| `client` | Existing SDK instance. Mutually exclusive with `config`, `options` and `axiosConfig`. |
| `workers` | Array of [HatchetWorkerOptions](workers.md). Omit for a producer. |
| `autoStart` | Defaults to true. Set false to defer worker startup. |
| `isGlobal` | Defaults to false. When true, exported providers are visible throughout the Nest application. |

For async configuration, import the modules that export your dependencies. Use `inject` with `useFactory`, or supply `useClass` or `useExisting` implementing `HatchetOptionsFactory.createHatchetOptions()`. The method returns `HatchetModuleOptions` or a promise. See [configuration examples](configuration.md#async-configuration).

The [feature factory](workflows.md#feature-modules-and-native-definitions) receives `imports`, `inject` and `useFactory` plus `name` and optional `worker`. Its declaration's name must match `name`. Register the factory once.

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
| `@InjectHatchet()` | None | Inject the root SDK client |
| `@InjectWorkflow(name)` | Feature name | Inject a native declaration exported by `forFeature` |

Step decorators use the method as `fn`. Step names default to the method name. Standalone declarations require a name. The library re-exports the SDK types `Context`, `DurableContext` and `Worker`. [Workflow examples](workflows.md) show how these values reach the handler.

## Injected services

| Service | Public operations |
| --- | --- |
| `HatchetRegistry` | `getWorkflow(name)`, `getTask(name)`, `getWorker(name)`, `start()` and `stop()`. Nest calls `onModuleInit`, `onApplicationBootstrap` and `onModuleDestroy`. See [lifecycle](workers.md). |
| `HatchetResources` | [Dashboard clients and operations](resources.md#method-reference) including `overview` and `deleteRateLimit`. |
| `HatchetEndpoints` | `list`, `get`, `create`, `update`, `events` and `delete` for [registered deployments](serverless.md#register-a-deployment). Also available at `resources.endpoints`. |
| `HatchetClient` | The configured official SDK instance. See the [native client](#native-client) below. |

`HATCHET_CONTEXT_TYPE` is the Nest execution context string `hatchet`. Check it in cross-transport guards and interceptors before accessing transport-specific arguments. `HATCHET_MODULE_OPTIONS` identifies the internal root options provider, useful for overrides in Nest tests. It is not a public provider exported from the root module. Use `getWorkflowToken(name)` when resolving or overriding native feature declarations programmatically.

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
