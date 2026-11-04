# @usex/nestjs-hatchet

Run [Hatchet v1](https://docs.hatchet.run/v1) tasks and workflows as NestJS providers. Nest supplies dependencies, handler execution and worker lifecycle management. The official TypeScript SDK handles registration, scheduling and execution.

This is a community integration. It uses the project layout and configurable module pattern from [nestjs/mcp](https://github.com/nestjs/mcp) and the processor discovery and scoped dependency patterns from [Nest Bull and BullMQ](https://github.com/nestjs/bull).

## Quick start

Use Node.js 22.12 or newer, NestJS 11 or 12, and `@hatchet-dev/typescript-sdk` 1.52.x or a compatible 1.x version. Enable `experimentalDecorators` and `emitDecoratorMetadata` in TypeScript.

### Local development with Docker Compose

Install Docker Compose v2 with support for `--wait`. From the project root, run

```sh
npm ci
docker compose up -d --wait
npm run test:local
npm run sample:local -- --once
```

[compose.yml](compose.yml) runs [Hatchet Lite](https://docs.hatchet.run/self-hosting/hatchet-lite) and PostgreSQL. Open [the dashboard](http://localhost:8888) with the initial local credentials `admin@example.com` and `Admin123!!`. The dashboard and gRPC port `7077` bind to loopback. PostgreSQL stays on the Compose network. Use this configuration for local development only.

Both npm commands start the stack if needed, wait for the health checks and obtain a 24-hour token for the local tenant. The token stays in the child process environment. No changes to `.env` or your shell are required. The tests and the Nest worker run on the host.

- `npm run test:local` runs the full suite including the live engine test.
- `npm run sample:local -- --once` builds the package and runs the greeting workflow once.
- `npm run sample:local` keeps the worker listening. Restart it to obtain a fresh token.
- `docker compose logs -f hatchet` follows engine and API logs.
- `docker compose down` stops the stack and keeps the database and Hatchet configuration. Adding `--volumes` deletes local runs, credentials and configuration.

### Use an existing Hatchet engine

Use a development tenant with worker and run permissions. From this checkout, set `HATCHET_CLIENT_TOKEN` in your shell using the credentials for [your engine](https://docs.hatchet.run/v1/running-locally). Keep tokens out of source control. The SDK reads the process environment. The sample does not load a dotenv file.

```sh
npm ci
npm run build
npm run start:sample -- --once
```

The [sample](sample/src) trims a name in one task, reads that output in another and prints `Hello, NestJS!`. Omit `--once` to keep the worker running. It also handles `user:created` events.

### Install the local package

To install the local build in an existing Nest application, run `npm pack` here and install the resulting tarball in the application.

```sh
npm install /path/to/usex-nestjs-hatchet-0.1.0.tgz @hatchet-dev/typescript-sdk@^1.52.0 zod
```
