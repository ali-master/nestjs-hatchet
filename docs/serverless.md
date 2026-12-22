# Serverless endpoints

Use the [Hatchet serverless operator](https://docs.hatchet.run/v1/serverless) to deliver signed requests to Nest handlers. Enable Serverless endpoints under Labs Preview in your test tenant. Registration and deployment are separate actions.

## Nest with Express or Fastify

Install `@hatchet-dev/serverless@^0.2.1` and the matching Nest version of `@nestjs/platform-express` or `@nestjs/platform-fastify`. Add `ws@^8` for durable upgrades. The core library and its worker entry point do not load these optional modules.

Run the [sample](../sample/src/serverless.ts) locally with `HATCHET_SIGNING_SECRET` set in your shell.

```sh
# Express
npm run sample:serverless
# Or use Fastify
npm run sample:serverless -- --fastify
```

The sample binds to `127.0.0.1:3000` by default. Configure `HOST` and `PORT` for a deployment. Both routes require operator signatures. A browser visit cannot test a trigger. The [HTTP integration test](../tests/node-endpoint.e2e.spec.ts) sends signed requests through a real Nest server.

```ts
import { HatchetServerlessModule } from '@usex/nestjs-hatchet/serverless';
import { mountHatchet } from '@usex/nestjs-hatchet/serverless/node';

// Import HatchetServerlessModule in the root module and register task providers.
const app = await NestFactory.create(AppModule);
mountHatchet(app, {
  workflows: ['invoice'],
  basePath: '/hatchet',
  durable: true,
});
await app.listen(3000);
```

For Fastify, import `FastifyAdapter` from `@nestjs/platform-fastify` and create the app with `NestFactory.create(AppModule, new FastifyAdapter())`. Keep the same `mountHatchet` call. Express uses middleware. Fastify uses an `onRequest` hook to hand matching requests to the SDK before JSON parsing. The SDK's `maxBodyBytes` option controls the signed body limit. Other routes keep their normal Nest request handling.

Mount before Nest initializes body parsing. The adapter verifies the original bytes at `POST /hatchet/healthcheck` and `POST /hatchet/trigger`. It also handles WebSocket upgrades for durable work. Avoid proxies that rewrite signed bodies. Provide a shared atomic `seenNonce` implementation for durable replay protection across replicas. The SDK's default nonce cache is local to one process.

Use a unique high-entropy `HATCHET_SIGNING_SECRET` of at least 32 characters per endpoint. After registration, set `HATCHET_ENDPOINT_ID` to bind deliveries to that endpoint. The token for outbound engine calls, `HATCHET_CLIENT_TOKEN`, is a separate secret. A pure `@StandaloneTask({ name: 'invoice', hatchetClient: false })` needs no engine access. Durable tasks require operator support. Keep batch tasks on regular workers.

## Fetch and platform adapters

Resolve `HatchetServerless` once from a Nest application context. Keep that context alive for all requests to the handler. Only named declarations are selected. Narrow the task list further with the SDK's `serve` option.

```ts
const endpoints = app.get(HatchetServerless);
const handler = endpoints.handler({
  workflows: ['invoice'],
  secret: signingSecret,
  endpointId,
  runtime: { name: 'node' },
});
const response = await handler.fetch(request);
```

For [Vercel](https://docs.hatchet.run/v1/serverless/vercel), pass the selected declarations to the official adapter in the server entry point. Install `@vercel/functions` and `ws` for durable delivery.

```ts
import { vercel } from '@hatchet-dev/serverless/vercel';

export const { GET, POST } = vercel({
  workflows: endpoints.select(['invoice']),
  basePath: '/api/hatchet',
});
```

For [Cloudflare Workers](https://docs.hatchet.run/v1/serverless/cloudflare-workers), use the official edge adapter and its secret bindings. The local adapter tests run under Node. Importing a complete Nest application in a Workers isolate depends on its Node compatibility settings and dependencies. For an edge-only bundle, share a native declaration between `HatchetModule.forFeature` and the Worker, keeping Node-specific Nest imports out of the Worker.

```ts
import { cloudflare } from '@hatchet-dev/serverless/cloudflare';
import { invoice } from './invoice.js';

export default cloudflare({ workflows: [invoice] });
```

## Register a deployment

Inject `HatchetEndpoints` from `HatchetModule.forRoot()` in an administrative application. Use the same tenant as the deployment. Supply HTTPS URLs on port 443. Do not register on every cold start.

```ts
const endpoint = await endpoints.create({
  name: 'invoice',
  healthcheckUrl: 'https://jobs.example.com/hatchet/healthcheck',
  triggerUrl: 'https://jobs.example.com/hatchet/trigger',
  signingSecret,
});
const id = endpoint.metadata.id;
const health = await endpoints.get(id);
const events = await endpoints.events(id, { limit: 10 });
```

Use `list({ limit, offset })` for pagination, `update(id, changes)` for settings or secret rotation, and `delete(id)` to unregister. Check [the management contract](https://docs.hatchet.run/v1/serverless/managing-endpoints) for endpoint kinds, limits and health status. Registration never provisions hosting.
