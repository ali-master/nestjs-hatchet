# Client configuration

`HatchetModule.forRoot` and `forRootAsync` accept the same [`HatchetConnectionOptions`](../lib/interfaces/hatchet-module-options.interface.ts) under `config`. Pass a token from your application or the local Compose command. The module trims it and rejects blank credentials.

```ts
// Works with both self-hosted and Cloud tokens that include addresses
HatchetModule.forRoot({ config: { token } });
```

To use the same host for gRPC and HTTP, pass a hostname, IPv4 address or IPv6 address without a scheme or port.

```ts
HatchetModule.forRoot({
  config: { token, host: 'localhost', grpcPort: 7077, apiPort: 8888 },
});
```

```ts
// Cloud with a custom retry count and worker health check
HatchetModule.forRoot({
  config: {
    token,
    namespace: 'orders',
    healthcheck: { enabled: true },
    retrier: { maxAttempts: 3 },
    otel: { excludedAttributes: ['input'] },
  },
});
```

Each override changes only the supplied fields. For example, the Cloud worker above uses health check port `8001` and retains the default retry interval and jitter. The module resolves each address in this order.

1. An explicit `host_port` or `api_url` wins for that address.
2. With `host`, the module builds both endpoints using `grpcPort` (default `7077`) and `apiPort` (default `8888`). Loopback hosts use HTTP. Other hosts use HTTPS.
3. Without `host`, the client uses `grpc_broadcast_address` and `server_url` from the token. A port override changes only the corresponding port, preserving separate hosts and the API path. Supply missing addresses directly.

The default `tls_config.tls_strategy` is `none` only when both addresses point to loopback and the API uses HTTP. All other connections default to `tls`. Remote engines require HTTPS and gRPC TLS or mTLS.

| Shared setting | Default |
| --- | --- |
| `namespace` | Empty string |
| `healthcheck` | `{ enabled: false, port: 8001 }` |
| `log_level` | `INFO` |
| `grpc_max_recv_message_length`, `grpc_max_send_message_length` | 4 MiB each |
| `retrier` | `{ maxAttempts: 8, initialInterval: 0.1, maxJitter: 100 }` |
| `otel` | `{ excludedAttributes: [], includeTaskNameInSpanName: false, individualRunSpansForBulkRun: false }` |

**Upgrading from 0.1.0** — If you supplied a partial `config` and relied on the SDK to find a token, pass `config.token` explicitly. Omit the entire `config` object to keep SDK configuration discovery, including environment variables. You can also inject an existing `client`. See the [Cloud test guide](cloud-testing.md) for the opt-in test target.

## Separate API and gRPC addresses

Use the SDK fields if your endpoints have different hostnames or the API sits behind a path prefix. Supply the actual addresses issued for your deployment.

```ts
import type { HatchetConnectionOptions } from '@usex/nestjs-hatchet';

export function connection(token: string): HatchetConnectionOptions {
  return {
    token,
    host_port: 'grpc.example.com:443',
    api_url: 'https://api.example.com/hatchet',
    tls_config: { tls_strategy: 'tls' },
    log_level: 'WARN',
    healthcheck: { enabled: true, port: 8010 },
    grpc_max_send_message_length: 8 * 1024 * 1024,
    retrier: { maxAttempts: 4, maxJitter: 0 },
  };
}
```

Ports must be integers from 1 through 65535. With `host`, pass a bare name such as `localhost`, `192.168.10.8` or `::1`. Supply a protocol only in `api_url`. For mutual TLS, configure `tls_config.tls_strategy` as `mtls` and provide the SDK's certificate, key and CA file settings.

## Async configuration

Use an imported provider for credentials that are resolved during bootstrap. The following module reads the Docker token from standard input once. Replace the factory with your own secret provider in a service.

```ts
import { readFileSync } from 'node:fs';
import { Module } from '@nestjs/common';
import { HatchetModule } from '@usex/nestjs-hatchet';

const TOKEN = Symbol('hatchet-token');

@Module({
  providers: [{ provide: TOKEN, useFactory: () => readFileSync(0, 'utf8') }],
  exports: [TOKEN],
})
class CredentialsModule {}

@Module({
  imports: [
    HatchetModule.forRootAsync({
      imports: [CredentialsModule],
      inject: [TOKEN],
      useFactory: async (token: string) => ({
        config: { token, host: 'localhost' },
      }),
    }),
  ],
})
export class ProducerModule {}
```

With `useClass`, Nest constructs an options provider. With `useExisting`, Nest reuses a provider exported by an imported module. Both implement `HatchetOptionsFactory`. Set `isGlobal` on the registration when other modules need the same client.

## Bring an existing SDK client

Pass `HatchetModule.forRoot({ client, workers })` for a client configured with middleware, authentication or an embedded engine. Do not combine `client` with `config`, `options` or `axiosConfig`. Nest manages the workers declared in the module. You own the external client's lifetime and any sidecar it started.

[All root options](api.md#registration) · [Worker registration](workers.md) · [Local credentials](local-development.md)
## Multiple connections

Give each additional root a unique name. Pass the same name to the task, workflow or native feature and its consumers. The [example](../sample/src/features/connections.ts) accepts two preconfigured clients.

```ts
import { Inject, Injectable, Module } from '@nestjs/common';
import {
  HatchetModule, HatchetResources, InjectHatchet, connectionToken,
  type HatchetClient,
} from '@usex/nestjs-hatchet';

@Injectable()
class Billing {
  constructor(
    @InjectHatchet('payments') readonly payments: HatchetClient,
    @Inject(connectionToken(HatchetResources, 'mail')) readonly mail: HatchetResources,
  ) {}
}

@Module({
  imports: [
    HatchetModule.forRoot({ name: 'payments', config: { token: paymentsToken } }),
    HatchetModule.forRoot({ name: 'mail', config: { token: mailToken } }),
  ],
  providers: [Billing],
})
class BillingModule {}
```

Supply `paymentsToken` and `mailToken` from your application. For async credentials put `name`, `refs` and `workerRefs` beside `useFactory`. Unnamed declarations belong to the default root. Use `@StandaloneTask({ name: 'send', connection: 'mail' })` for a named worker and set `workers` on that root. Keep connections in the same application only when it is safe for the process to access both tenants.
