# Cloud and local integration tests

## Choose a test target

| Command | Target | What runs |
| --- | --- | --- |
| `npm test` | In process and loopback | Nest modules, worker failure paths, sandbox cleanup doubles, signed Fetch, Express and Fastify delivery, WebSocket and TCP producers, adapter functions, durable eviction and resume with the SDK test operator |
| `npm run test:graphql` | Loopback, isolated GraphQL sample | Apollo on Express and Fastify, Mercurius on Fastify, mutations, queries and invalid run IDs |
| `npm run test:local` | Persistent full stack | Offline suite plus real workers, task and queue metrics, tenant policies, resource lists, DAGs, retries, child runs, events, batch tasks, schedules and cron |
| `npm run test:lite` | Persistent Lite stack | Same local checks against the single Hatchet container and PostgreSQL |
| `npm run test:labs` | Disposable full stack | Local suite plus dynamic DAGs, durable streams, authenticated webhooks, filters, rate limits, session-only reads and disabled endpoint and sandbox provider management |
| `npm run test:containers` | Disposable Lite and PostgreSQL | Tenant access, outbox leases, retries, rollback and replay |
| `npm run test:orm` | Disposable PostgreSQL | Invoice and outbox transactions with TypeORM, Prisma and MikroORM |
| `npm run test:cloud` | Explicit test tenant | Live worker tests, tenant checks and selected opt-in features |

The local targets use Vitest setup to obtain a short-lived token and the host and ports published by Compose. Vitest passes these values in memory as `config.token`, `config.host`, `config.grpcPort` and `config.apiPort`. All three targets select their own local client even when Cloud credentials are present.

The Labs command requires Compose 2.24.4 or newer for `!override`. It combines [the full stack](../compose.yml) with [isolated ports](../compose.labs.yml) under a unique project name. The engine seeds its tenant defaults before tests start. Tests verify the feature flags, observability and Prometheus configuration, then exercise dynamic DAGs, streams and administrative operations. The dashboard session cookie is used only for session-specific checks. No external sandbox or deployed serverless endpoint is required. Cleanup removes only the disposable project's volumes.

See [local development](local-development.md) for the two persistent stacks, sample runners and ports.

## Run on a disposable Cloud tenant

Choose a separate tenant with permissions for workers, runs, events, schedules, cron, metrics, logs, filters, webhooks, rate limits and tenant reads. Cloud tests create real workflows and run history. The tests delete their temporary schedules and cron triggers. Executions and provider resources may incur charges.

Supply `HATCHET_CLOUD_TOKEN` via your shell or a secret store. Clear local overrides before running. The tests deliberately refuse to fall back to `HATCHET_CLIENT_TOKEN`. Set `HATCHET_CLOUD_TENANT_ID` to check the expected tenant before starting workers.

```sh
unset HATCHET_CLIENT_HOST_PORT HATCHET_CLIENT_API_URL HATCHET_CLIENT_TLS_STRATEGY
npm run test:cloud
```

The [environment template](../.env.example) lists optional settings. The command reads exported environment variables. Keep credentials out of tracked files and logs.

| Variable | Effect |
| --- | --- |
| `HATCHET_DYNAMIC_DAG_TEST=1` | Compose two standalone tasks on an engine supporting dynamic DAGs |
| `HATCHET_STREAMS_TEST=1` | Publish and consume a unique topic, then reset it |
| `HATCHET_ENDPOINTS_TEST=1` | Create a disabled registration, exercise its management API and remove it |
| `HATCHET_CLOUD_ENDPOINT_ID` | Check ownership and operator events for an existing endpoint |
| `HATCHET_CLOUD_INVOKE_TEST=1` | Require the endpoint above to be healthy and trigger the deployed `nest-serverless-echo` sample by name |
| `HATCHET_SANDBOX_TEST=1` | Create a real sandbox, write and read a file, and terminate the workspace |
| `HATCHET_SANDBOX_PROVIDER` | Select a configured provider by name when several are available |

Enable [durable streams](https://docs.hatchet.run/v1/durable-streams), [serverless endpoints](https://docs.hatchet.run/v1/serverless) and [sandboxes](https://docs.hatchet.run/v1/sandboxes) only for the corresponding tests. A disabled registration verifies the management API. The deployment test needs a live [sample endpoint](serverless.md) with its own signing secret. Hatchet routes by action, so use a tenant where the sample is the only deployment serving that action.

## Sandboxes

Install `@hatchet-dev/sandbox@^0.1.8`. Add `HatchetSandbox` from `@usex/nestjs-hatchet/sandbox` to the providers of a module that can inject `HatchetClient`. Configure the sandbox provider in the tenant first.

```ts
const output = await sandboxes.run({ provider: 'my-provider' }, async sandbox => {
  await sandbox.files.write('input.txt', 'hello');
  return (await sandbox.exec('cat input.txt')).stdout;
});
```

`run` terminates the workspace after the callback, including on failure. If both execution and cleanup fail, it reports both errors. Use `sandboxes.workspaces.list()`, `create()` and `connect(id)` for persistent sessions. You own their lifetime. The SDK also supports deletion by filter, which removes matching workspaces and snapshots. Keep untrusted input out of shell commands.
