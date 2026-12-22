# Nest integration recipes

These examples use the public package. Build the library before compiling `sample/src/features`.

## Named connections

Set `name` on forRoot or forRootAsync (outside the factory). Match it with `connection` on standalone tasks, workflows and forFeature. Each root has independent worker assignments. Use unique names. Duplicate roots and references to unknown named connections fail at bootstrap. Inject named services with `connectionToken(HatchetResources, name)` or `@InjectHatchet(name)`. Unnamed declarations stay with the default root.

[Sample](../sample/src/features/connections.ts) · [Tests](../tests/connections.spec.ts)

## Typed triggers

Pass `refs` at registration time. Use `@InjectTask(Tasks.prototype.method)` with `TaskRef<Tasks["method"]>` or `@InjectWorkflow(Dag)` with `WorkflowRef<Dag>` for a class containing only steps named after their methods. For renamed steps, helper methods or separate services use a shared `workflowContract<Input, Result>`. String injection still resolves a native forFeature declaration.

[Sample](../sample/src/features/references.ts) · [Tests](../tests/references.spec.ts)

## Worker placement and injection

Use `@Worker(name, connection?)` on a provider to select a configured worker. Method options take precedence. Static roots export `WorkerRef` automatically. For async roots pass `workerRefs` next to `useFactory`. Access `.current` after bootstrap.

[Sample](../sample/src/features/worker-injection.ts) · [Tests](../tests/worker-injection.spec.ts)

## Retry

Stack policies on tasks in either order. Duplicate options fail at discovery. Use backoff for transient failures and make external writes idempotent.

[Sample](../sample/src/features/retry.ts) · [Tests](../tests/retry.spec.ts)

## Timeout

Bound execution and queue wait separately using SDK durations.

[Sample](../sample/src/features/timeout.ts) · [Tests](../tests/timeout.spec.ts)

## Concurrency

Limit parallel runs per CEL key across workers. Can also decorate a workflow class.

[Sample](../sample/src/features/concurrency.ts) · [Tests](../tests/concurrency.spec.ts)

## RequiresWorkerLabels

Require a matching label on the worker. Set labels on the worker before submitting work.

[Sample](../sample/src/features/labels.ts) · [Tests](../tests/labels.spec.ts)

## Idempotent

Use server-side TTL or status keys on workflows and standalone tasks. Requires engine support. Retries of the same run still need idempotent side effects.

[Sample](../sample/src/features/idempotency.ts) · [Tests](../tests/idempotency.spec.ts)

## WorkflowVersion

Set the version registered with Hatchet. For incompatible schemas deploy two different workflow names, route new producers to the new name and drain the old runs before retiring its worker.

[Sample](../sample/src/features/version.ts) · [Tests](../tests/version.spec.ts)

## Rate limits

Static quotas are upserted once per key on managed worker startup. Conflicting definitions within a connection fail discovery. Replace `key` with `dynamicKey: 'input.id'` for a per-input quota. Producer-only processes never modify tenant quotas.

[Sample](../sample/src/features/limits.ts) · [Tests](../tests/limits.spec.ts)

## Event triggers

An `@OnEvent` method is a standalone task. Add `@StandaloneTask` to override its name. For multiple events or mixed triggers supply `on` directly instead of stacking trigger decorators.

[Sample](../sample/src/features/event.ts) · [Tests](../tests/event.spec.ts)

## Recurring work

`@Cron` and `@Every` use the workflow's native `on.cron` registration. Replicas register the same deterministic definition without a local timer or extra cron create calls. Deploy the changed declaration consistently across replicas. Use a five-field expression and an engine supporting `CRON_TZ` for IANA zones. `Every` accepts wall-clock intervals dividing an hour or day. For separately created cron IDs use `resources.triggers.updateCron(id, {enabled:false})` and pass true to resume.

[Sample](../sample/src/features/schedules.ts) · [Tests](../tests/schedules.spec.ts)

## Execution context

Typed triggers forward requestId, correlationId, traceId, tenantId, userId and locale via additionalMetadata. For raw client calls pass `context.options(opts, allowedKeys)`. Select verified identity from application data. Metadata is never proof of authorization. Register the interceptor at the producer boundary or call `context.run` manually. Plain batch contexts may not expose per-run IDs.

[Sample](../sample/src/features/propagation.ts) · [Tests](../tests/propagation.spec.ts)

## Lifecycle listeners

Register a singleton listener provider with `@OnHatchetEvent()` or `@OnTaskStarted`, `@OnTaskCompleted`, `@OnTaskFailed`, `@OnTaskRetry`, `@OnWorkerReady`, `@OnWorkerError`, `@OnWorkerDraining` or `@OnWorkerShutdown` (call each decorator). Filter by event.connection. These are local Nest handler attempts, including retries, and managed worker transitions. Retry means a new attempt started. Draining runs before stop, shutdown after successful drain. Keep listeners short, they are awaited. Exceptions in listeners are isolated.

[Sample](../sample/src/features/events.ts) · [Tests](../tests/events.spec.ts)

## DTO validation

Install `class-transformer` and `class-validator`. Nest pipes already receive the task input as a body parameter. Use `ValidationPipe` with transform and whitelist enabled. Reject unexpected fields when consuming untrusted input.

[Sample](../sample/src/features/dto.ts) · [Tests](../tests/dto.spec.ts)

## Zod validation

`@ValidateTask(input, output?)` parses before invoking the Nest handler and validates the final result. Failed parses reject the attempt. Install Zod in the consuming app.

[Sample](../sample/src/features/schema.ts) · [Tests](../tests/schema.spec.ts)

## Streaming transports

Authorize each run or topic before opening the stream. `observe(runId)` exposes transient output. `topic(name,{cursor})` delivers durable bytes. Use `sse` for UTF-8 data with the last event ID. GraphQL resolvers can return `streams.subscription(id, fieldName)` as an async iterable. Cancelling an RxJS subscription requests iterator return and aborts durable subscriptions.

[Sample](../sample/src/features/streaming.ts) · [Tests](../tests/streaming.spec.ts)

## Terminus health probes

Import `TerminusModule` in the HTTP application. Liveness stays up while the process responds. `checkConnection` probes worker list access. `checkWorker` requires a ready, unpaused local worker. Remote probes default to three seconds. Configure SDK request timeouts too. Use `registry.workerState(name)` to inspect local startup and drain.

[Sample](../sample/src/features/health.ts) · [Tests](../tests/health.spec.ts)

## Structured logs

Register `HatchetLogger` as a provider or use a factory with a Pino or Winston logger. Only execution identifiers, timing and lifecycle fields are forwarded. No input, error payload or metadata is logged by the adapter.

[Sample](../sample/src/features/logging.ts) · [Tests](../tests/logging.spec.ts)

## HTTP errors

Register the filter on HTTP controllers. SDK idempotency collisions become 409. Wrap other SDK failures explicitly in `HatchetRequestError` for a redacted 502. Task failures still propagate to Hatchet for retry.

[Sample](../sample/src/features/exceptions.ts) · [Tests](../tests/exceptions.spec.ts)

## Prometheus

Install `prom-client` and register the factory in one Nest module. Export your registry on an authenticated metrics route. Labels exclude user and run IDs. `client.metrics.scrapePrometheusMetrics()` separately provides tenant-level data.

[Sample](../sample/src/features/metrics.ts) · [Tests](../tests/metrics.spec.ts)

## OpenTelemetry

Configure the OpenTelemetry provider, context manager and W3C propagator in your application. Pass `traceMetadata()` as additionalMetadata at submission, then add `@UseInterceptors(HatchetTraceInterceptor)` to task methods for a local consumer span. The helper excludes baggage and task payloads. Avoid duplicate instrumentation when the SDK already emits equivalent spans.

[Sample](../sample/src/features/tracing.ts) · [Tests](../tests/tracing.spec.ts)

## Testcontainers

Install `testcontainers` in the test project. The helper starts PostgreSQL and a disposable Lite server on random Docker ports. Use a private test host. Always stop it in finally. Run `npm run test:containers` with Docker available.

[Sample](../sample/src/features/containers.ts) · [Tests](../tests/containers.spec.ts)

## Transactional outbox

Import the optional `/outbox` entry point. Apply `outboxSchema` once through a migration. Use the same PostgreSQL transaction as the business write. A separate process calls `poll(signal, reportError)` on an independent pool. Claims use SKIP LOCKED and a renewal-by-reclaim lease. Limit SDK timeouts to less than the lease. Delivery is at least once. A crash after trigger and before acknowledgment can send a duplicate. Deduplicate using the stable business ID in your workflow input. Failures back off exponentially. Inspect `dead_at IS NOT NULL` and call `replay(id)` after correcting the cause. Retain acknowledged rows through your deduplication window. Protect and expire stored input according to application policy.

Run `npm run test:orm` with Docker to exercise all three adapters against a disposable PostgreSQL instance. The [transaction example](../sample/outbox/orm.test.mjs) inserts an invoice and its message in the same transaction, aborts the first attempt, then commits the second. It stubs only the Hatchet submission. The [relay tests](../tests/outbox.spec.ts) cover lease claims, concurrent pollers and dead-letter replay.

[Sample](../sample/src/features/outbox.ts) · [Tests](../tests/outbox.spec.ts)

## TypeORM outbox adapter

Pass the EntityManager supplied by dataSource.transaction. Use the same adapter with a non-transactional client for the relay. Apply the PostgreSQL migration before starting it.

[Sample](../sample/src/features/outbox-typeorm.ts) · [Tests](../tests/outbox-typeorm.spec.ts)

## Prisma outbox adapter

Pass the transaction client supplied by prisma.$transaction. SQL templates are constant in the relay and values always travel as separate parameters. Use the same adapter with a non-transactional client for the relay. Apply the PostgreSQL migration before starting it.

[Sample](../sample/src/features/outbox-prisma.ts) · [Tests](../tests/outbox-prisma.spec.ts)

## MikroORM outbox adapter

Use the SQL EntityManager inside em.transactional so execute uses the active transaction. The adapter translates positional placeholders for the internal outbox SQL only. Use the same adapter with a non-transactional client for the relay. Apply the PostgreSQL migration before starting it.

[Sample](../sample/src/features/outbox-mikroorm.ts) · [Tests](../tests/outbox-mikroorm.spec.ts)

## Mock clients and fake time

Import `HatchetTestingModule.forRoot({mock:true})` instead of the real root in a Nest test. `mockWorkflow` and `mockTask` stub producer runs. Use `runTask` for a real handler. Await or observe the mock result after advancing each retry delay. Register `expect.extend(hatchetMatchers)` in Jest or Vitest setup. Custom matcher type declarations can be added to your runner's assertion interface.

[Sample](../sample/src/features/mock.ts) · [Tests](../tests/mock.spec.ts)

## OpenAPI

Install `@nestjs/swagger` matching your Nest major. Import `ApiHatchetRun` from `/swagger` and return `{runId}` with HTTP 202. This decorator only describes a route. Register guards, validation and error filters separately.

[Sample](../sample/src/features/swagger.ts) · [Tests](../tests/swagger.spec.ts)

## Worker autoscaling

Register a single `HatchetAutoscaler` via useFactory in an elected controller. Supply load for the target worker group and a scale callback to your orchestrator. Each tick targets ceil((running + queued) / slots) within min and max. Underload must persist across the downscale delay. Avoid tenant-wide demand for unrelated worker pools. Set a metric window covering the oldest queued work and use graceful termination in the deployment.

[Sample](../sample/src/features/scaling.ts) · [Tests](../tests/scaling.spec.ts)

## Nest Devtools

Enable Nest snapshots in development. The serialized Nest graph exposes `hatchet` entrypoints with method, workflow, connection and role. Inspect the graph offline or load it into the Nest Devtools graph viewer. Never expose a development inspector to untrusted clients.

[Sample](../sample/src/features/devtools.ts) · [Tests](../tests/devtools.spec.ts)

## Inspection CLI

Run `npm run build && npx tsc -p sample/tsconfig.json`, then `node dist/cli/main.js list sample/dist/features/inspect.js`. In an installed consumer use `npx nestjs-hatchet doctor`, `list` or `validate` with a compiled entry. Doctor checks dependency resolution and optionally validates the entry. Supply only trusted, side-effect-free providers and their dependencies. Nest executes their constructors and lifecycle hooks. The inspector disables worker startup and does not probe a tenant.

[Sample](../sample/src/features/inspect.ts) · [Tests](../tests/inspect.spec.ts)

## Workflow visualizer

After compiling the inspection example run `node dist/cli/main.js graph sample/dist/features/inspect.js html > workflows.html`. Open it locally to search and zoom. Other formats are `mermaid`, `json` and `svg`. Graphs show static step dependencies. Dynamic runtime fan-out cannot be inferred. JSON also indicates success and failure hooks.

[Sample](../sample/src/features/graph.ts) · [Tests](../tests/graph.spec.ts)

## Nest schematics

Install the published version with `nest add @usex/nestjs-hatchet`. The `nest-add` schematic writes a producer-only `registerHatchet(config)` factory. Import its result in AppModule, add workers explicitly when ready and register generated providers. Run `nest g workflow payment -c @usex/nestjs-hatchet`. Replace workflow with `task`, `worker` or `cron`. The worker generator selects an existing worker by name. No existing files are overwritten.

[Sample](../sample/src/features/schematics.ts) · [Tests](../tests/schematics.spec.ts)
