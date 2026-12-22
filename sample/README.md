# Hatchet examples

Run `npm ci` once at the repository root. Each `npm run sample:local` command builds the library, starts [the full stack](../compose.yml) if needed and pipes a development token into [the local client configuration](src/local.ts). Open [Hatchet](http://localhost:8888) to inspect the results.

## Explore the integration

- Run `npm run sample:features` for the [offline demo](src/features/demo.ts). It validates an order, captures a completion event and simulates a failed submission followed by a successful retry.
- Open the [recipe index](../docs/features.md) for a sample and test per feature. Files under [src/features](src/features/) are focused provider examples. Register only the ones you need.
- Inspect [a checkout DAG](src/features/inspect.ts) after the demo builds the examples. Run `node dist/cli/main.js list sample/dist/features/inspect.js` or `node dist/cli/main.js graph sample/dist/features/inspect.js html > workflows.html`.
- Run `npm run test:orm` with Docker for the [outbox example](outbox/orm.test.mjs). Each adapter writes a business row and an outbox message in the same PostgreSQL transaction.
- See [HTTP and WebSocket feeds](src/features/streaming.ts) and the [GraphQL resolver](graphql/progress.ts). Enforce ownership before opening a run or topic.

## Basic

```sh
npm run sample:local -- hello
npm run sample:local -- overview
```

- [Hello](src/basic/hello.ts) registers one method with `@StandaloneTask`. The [runner](src/main.ts) resolves it by name and waits for `{ message: 'Hello, NestJS!' }`.
- [Overview](src/basic/overview.ts) injects `HatchetResources` in a producer-only application. It reads the tenant name, task counts over the last hour and up to five recent run IDs. Run it after another example to see your own history.

## Workflows and triggers

```sh
npm run sample:local -- --once
npm run sample:local -- schedule
```

- [Greeting](src/greeting.workflow.ts) trims the input in `normalize`. The `greet` task reads the parent output and calls an injected service. Omit `-- --once` to keep a worker listening for `user:created` events with a `name` field.
- [Scheduling](src/advanced/scheduling.ts) creates a run one hour in the future and an annual cron. It disables the cron, reads the saved state and prints both IDs with `enabled: false`. Nested `finally` blocks delete both registrations before the example exits.

## Batch and durable work

```sh
npm run sample:local -- batch
npm run sample:local -- orders
```

- [Catalog](src/advanced/batch.ts) batches three quotes, using the original task run IDs as output keys. The results in input order are 320, 400 and 960 cents. The one-second flush interval also permits a partial batch.
- [Checkout](src/advanced/orders.ts) runs `validate` and `total` in parallel. The durable `finalize` step waits for both, sleeps for one second and calls a child task. Look for `order-42: 1550 cents` in the receipt. The worker reserves separate capacity for the parent and child.

## GraphQL

The [GraphQL API](graphql/README.md) sends work to the greeting worker from a separate Nest application. Choose Apollo on Express or Fastify, or use Mercurius on Fastify. Run `npm run test:graphql` from the repository root to prepare the sample and test the three combinations without credentials.

## Other targets

Use `npm run sample:lite -- orders` to run any example against [Hatchet Lite](../compose.lite.yml) on [localhost:8889](http://localhost:8889). Replace `orders` with the example name. The full and Lite samples read addresses from their respective tokens. Both leave run history in the selected tenant.

The [serverless example](src/serverless.ts) exposes a signed HTTP handler. Follow the [serverless guide](../docs/serverless.md) to set a signing secret and start it. It does not use a polling worker.
