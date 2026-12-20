# Cloud and local integration tests

## Choose a test target

| Command | Target | What runs |
| --- | --- | --- |
| `npm test` | In process and loopback | Nest modules, worker failure paths, sandbox cleanup doubles, signed Fetch and Express delivery, adapter functions, durable eviction and resume with the SDK test operator |
| `npm run test:local` | Persistent development Compose project | Offline suite plus real workers, tenant access, DAGs, retries, child runs, events, batch tasks, schedules and cron |
| `npm run test:labs` | Disposable local Compose project | Local suite plus dynamic DAGs, durable stream round trip and disabled endpoint registration, update, event listing and deletion |
| `npm run test:cloud` | Explicit test tenant | Live worker tests, tenant checks and selected opt-in features |

The Labs command requires Docker Compose 2.24.4 or newer for `!override`. It uses a unique project, loopback ports and fresh volumes. It starts Hatchet Lite v0.125.0 because the SDK requires this version for dynamic DAGs. It enables durable streams and serverless registration through the local admin session and restarts the temporary engine to refresh tenant permissions. It removes only that project's volumes on completion. The persistent stack stays on v0.123.4.

## Run on a disposable Cloud tenant

Choose a separate tenant with permissions for workers, runs, events, schedules, cron and tenant reads. Cloud tests create real workflows and run history. The tests delete their temporary schedules and cron triggers. Executions and provider resources may incur charges.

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

`run` terminates the workspace after the callback, including on failure. If both execution and cleanup fail, it reports both errors. Use the exported SDK `Sandbox` class directly for persistent sessions, snapshots and reconnecting by ID. Keep untrusted input out of shell commands.
