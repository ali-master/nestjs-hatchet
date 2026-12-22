# Local development

Use Docker Compose 2.24.4 or newer. Run commands from the repository root. Docker is sufficient to start the services. Install the project dependencies with `npm ci` before running samples or tests.

| Stack | Start | Dashboard and API | gRPC | Test |
| --- | --- | --- | --- | --- |
| [Full](../compose.yml) | `docker compose up -d --wait` | [localhost:8888](http://localhost:8888) | `localhost:7077` | `npm run test:local` |
| [Lite](../compose.lite.yml) | `docker compose -f compose.lite.yml up -d --wait` | [localhost:8889](http://localhost:8889) | `localhost:7078` | `npm run test:lite` |

Both stacks bind published ports to loopback. PostgreSQL, RabbitMQ and SMTP stay on Docker networks. These settings use local credentials and plaintext connections. Do not expose them on a public interface.

Sign in to a new stack with `admin@example.com` and `Admin123!!`. Each stack has its own signing keys. If you use both dashboards, use separate browser profiles to avoid conflicting cookies on localhost.

## Full stack

[Hatchet's Compose architecture](https://docs.hatchet.run/self-hosting/docker-compose) runs the engine separately from the dashboard and API. This project pins the Hatchet images to `v0.126.1`. PostgreSQL 15 stores workflow data. RabbitMQ 4.2 handles messages. Keep RabbitMQ on the 4.2 line because newer versions can reject the classic queue arguments used by this engine.

```sh
docker compose up -d --wait
docker compose ps -a
docker compose logs -f engine dashboard
```

The `migration` and `setup-config` jobs should exit successfully. They prepare the schema, credentials and initial tenant before the engine starts. The dashboard starts after the engine reports readiness.

| Capability | Local configuration |
| --- | --- |
| Workflows and runs | Workers, DAG execution, replay, durable waits, scheduling, events, rate limits, filters, logs and webhooks |
| Tenant defaults | Audit logs, Prometheus metrics, strict metadata filtering, durable streams, serverless and sandbox operators, operator step direct completion |
| Operators | In-engine serverless and sandbox operators plus the gRPC operator service. Private infrastructure addresses remain blocked for operator delivery. |
| Observability | Worker trace ingestion, logs, monitoring and [Prometheus](http://localhost:9099/targets) scraping `engine:9090` every 10 seconds |
| Local email | Invitations and notifications go to [Mailpit](http://localhost:8025). SMTP stays internal. Messages are temporary and do not leave the stack. |

**Feature boundaries.** The server enables local operators and their tenant defaults. To execute real requests, [serverless](serverless.md) needs a reachable signed HTTPS deployment and [sandboxes](cloud-testing.md#sandboxes) need a configured provider. Third-party OAuth, Slack, external email delivery and managed Cloud services require their own configuration. No external credentials are bundled.

On this engine version the tenant API can report `dagOperator: false` even when dynamic DAG execution works. The [tenant response mapper](https://github.com/hatchet-dev/hatchet/blob/v0.125.0/api/v1/server/handlers/tenants/entitlements.go) leaves that field unset. The [engine selects the DAG operator](https://github.com/hatchet-dev/hatchet/blob/v0.125.0/pkg/repository/workflow.go) from the workflow definition. Use `npm run test:labs` to verify a real dynamic DAG, stream delivery and disabled provider registrations in a disposable copy of the full stack.

## Lite and existing installations

[Hatchet Lite](https://docs.hatchet.run/self-hosting/hatchet-lite) uses the `latest` image with its own PostgreSQL database and signing keys. The [Testcontainers helper](features.md#testcontainers) separately pins Lite to `v0.123.4` by default. The project name stays `nestjs-hatchet`. The full stack uses `nestjs-hatchet-full` and separate volumes. Both stacks can run together. Starting Full does not import Lite's runs or users.

If the original Lite installation still owns ports 8888 and 7077, run the Lite command first. It recreates the container with its new port bindings and retains the named volumes.

```sh
docker compose -f compose.lite.yml up -d --wait
docker compose up -d --wait
npm run sample:lite -- hello
```

Generate new Lite tokens after switching ports. Old tokens can advertise the previous addresses. Use the matching token with `config: { token }`, or supply `host: 'localhost', grpcPort: 7078, apiPort: 8889` for Lite. See [connection precedence](configuration.md).

## Credentials and shutdown

Samples pipe a temporary 24-hour token into the Nest process. Tests discover the published host and ports and pass a one-hour token through Vitest's in-memory context. Neither requires a local `.env` file. The Compose environment settings configure the containers themselves.

```sh
# Stop Full and retain its data
docker compose down

# Stop Lite and retain its data
docker compose -f compose.lite.yml down
```

Adding `--volumes` deletes the selected project's data and signing keys. After a reset, issue new tokens. Tenant defaults are applied at creation time, so changing them does not retroactively grant features to existing tenants.


## Run the examples

Run these commands from the repository root after `npm ci`. Each command selects one module. The [sample guide](../sample/README.md) explains the inputs, expected output and side effects.

| Level | Command | What to look for |
| --- | --- | --- |
| Basic | `npm run sample:local -- hello` | [One standalone task](../sample/src/basic/hello.ts) |
| Basic | `npm run sample:local -- overview` | [Read-only tenant summary](../sample/src/basic/overview.ts) without a worker |
| Intermediate | `npm run sample:local -- --once` | [A two-step greeting](../sample/src/greeting.workflow.ts) with an injected provider |
| Intermediate | `npm run sample:local -- schedule` | [One-off and recurring triggers](../sample/src/advanced/scheduling.ts) with cleanup |
| Advanced | `npm run sample:local -- batch` | [Three requests in a batch](../sample/src/advanced/batch.ts) with one result per input |
| Advanced | `npm run sample:local -- orders` | [Parallel checks, durable sleep and a child run](../sample/src/advanced/orders.ts) |
| Advanced | `npm run test:graphql` | [GraphQL resolver and local API](../sample/graphql/README.md) with Apollo or Mercurius |
| Advanced | `npm run sample:serverless` | [Signed HTTP endpoint](../sample/src/serverless.ts) with [separate setup](serverless.md) |

## Run your own compiled application

From this repository, pipe the temporary token into an application that reads standard input once, as in the [local sample](../sample/src/local.ts).

```sh
sh scripts/with-local-hatchet.sh node /path/to/your-app/dist/main.js
```

For Lite, add `--lite` immediately after the script name. To create a token directly for the full stack, use its admin container after startup.

```sh
docker compose run --rm --no-deps -T setup-config \
  /hatchet/hatchet-admin token create --config /hatchet/config \
  --tenant-id 707d0855-80ab-4e1f-a156-f1c4546cbf52 \
  --name nestjs-local --expiresIn 24h | node /path/to/your-app/dist/main.js
```

Use the tenant ID and credentials for the selected deployment. Do not commit generated tokens.
