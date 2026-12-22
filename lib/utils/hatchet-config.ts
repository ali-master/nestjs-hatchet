import { isIPv4, isIPv6 } from 'node:net';
import type { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import type { HatchetConnectionOptions } from '../interfaces/hatchet-module-options.interface.js';

/** Read only routing hints so inherited SDK settings cannot redirect a token. */
function tokenAddresses(token: string): {
  host_port: unknown;
  api_url: unknown;
} {
  try {
    const payload = token.split('.')[1];
    const claims = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    );
    return {
      host_port: claims.grpc_broadcast_address,
      api_url: claims.server_url,
    };
  } catch {
    throw new Error('Invalid Hatchet token');
  }
}

/** Restrict automatic plaintext connections to loopback addresses. */
function isLoopback(host: string) {
  return (
    host === 'localhost' ||
    host === '[::1]' ||
    (isIPv4(host) && host.startsWith('127.'))
  );
}

/** Normalize a bare host for use in both URL and gRPC authorities. */
function hostname(value: string) {
  const host = isIPv6(value) ? `[${value}]` : value;
  const url = URL.parse(`http://${host}`);
  const ipv6 =
    host.startsWith('[') && host.endsWith(']') && isIPv6(host.slice(1, -1));
  if (!url || (!ipv6 && url.hostname !== host.toLowerCase()))
    throw new Error(
      'Hatchet host must be a hostname or IP without a scheme or port',
    );
  return url.hostname;
}

/** Resolve per-connection defaults without sharing nested state between clients. */
export function resolveHatchetConfig({
  token,
  host,
  grpcPort,
  apiPort,
  ...config
}: HatchetConnectionOptions): NonNullable<
  Parameters<typeof HatchetClient.init>[0]
> {
  token = token?.trim();
  if (!token) throw new Error('A Hatchet token is required');
  for (const port of [grpcPort, apiPort]) {
    if (
      port !== undefined &&
      (!Number.isInteger(port) || port < 1 || port > 65535)
    )
      throw new Error('Hatchet ports must be integers between 1 and 65535');
  }

  const shared = host === undefined ? undefined : hostname(host);
  const hints =
    !shared && (!config.host_port || !config.api_url)
      ? tokenAddresses(token)
      : undefined;
  const host_port =
    config.host_port ??
    (shared ? `${shared}:${grpcPort ?? 7077}` : hints?.host_port);
  const api_url =
    config.api_url ??
    (shared
      ? `${isLoopback(shared) ? 'http' : 'https'}://${shared}:${apiPort ?? 8888}`
      : hints?.api_url);
  const api = typeof api_url === 'string' ? URL.parse(api_url) : null;
  if (
    typeof host_port !== 'string' ||
    !host_port.trim() ||
    typeof api_url !== 'string' ||
    !api ||
    !['https:', 'http:'].includes(api.protocol)
  )
    throw new Error('Hatchet requires a gRPC host_port and a valid api_url');

  const grpc = URL.parse(`grpc://${host_port}`);
  if (!grpc?.hostname) throw new Error('Invalid Hatchet gRPC host_port');
  const overrideGrpc = hints && !config.host_port && grpcPort !== undefined;
  const overrideApi = hints && !config.api_url && apiPort !== undefined;
  if (overrideApi) api.port = String(apiPort);
  const local =
    isLoopback(grpc.hostname.toLowerCase()) && isLoopback(api.hostname);
  const tls_strategy =
    config.tls_config?.tls_strategy ??
    (local && api.protocol === 'http:' ? 'none' : 'tls');
  if (!local && (api.protocol !== 'https:' || tls_strategy === 'none'))
    throw new Error('Remote Hatchet connections require HTTPS and gRPC TLS');

  return {
    ...config,
    token,
    host_port: overrideGrpc ? `${grpc.hostname}:${grpcPort}` : host_port,
    api_url: overrideApi ? api.href : api_url,
    tls_config: { ...config.tls_config, tls_strategy },
    namespace: config.namespace ?? '',
    healthcheck: {
      enabled: config.healthcheck?.enabled ?? false,
      port: config.healthcheck?.port ?? 8001,
    },
    log_level: config.log_level ?? 'INFO',
    grpc_max_recv_message_length:
      config.grpc_max_recv_message_length ?? 4 * 1024 * 1024,
    grpc_max_send_message_length:
      config.grpc_max_send_message_length ?? 4 * 1024 * 1024,
    retrier: {
      maxAttempts: config.retrier?.maxAttempts ?? 8,
      initialInterval: config.retrier?.initialInterval ?? 0.1,
      maxJitter: config.retrier?.maxJitter ?? 100,
    },
    otel: {
      excludedAttributes: config.otel?.excludedAttributes ?? [],
      includeTaskNameInSpanName:
        config.otel?.includeTaskNameInSpanName ?? false,
      individualRunSpansForBulkRun:
        config.otel?.individualRunSpansForBulkRun ?? false,
    },
  };
}
