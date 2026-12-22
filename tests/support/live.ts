import { inject } from 'vitest';
import { HatchetClient, type HatchetModuleOptions } from '../../lib/index.js';
import { resolveHatchetConfig } from '../../lib/utils/hatchet-config.js';

declare module 'vitest' {
  interface ProvidedContext {
    localHatchet: {
      token: string;
      host: string;
      grpcPort: number;
      apiPort: number;
      session?: string;
    } | null;
  }
}

export const local = inject('localHatchet');
export const cloud = !local && process.env.HATCHET_TEST_CLOUD === '1';
export const live = Boolean(local) || cloud;
export const labs = Boolean(local?.session);

/** Select an explicit loopback configuration or an opted-in Cloud tenant. */
export function liveOptions(): HatchetModuleOptions {
  if (local) {
    const { token, host, grpcPort, apiPort } = local;
    return { config: { token, host, grpcPort, apiPort } };
  }
  if (!cloud) throw new Error('Choose test:local, test:labs or test:cloud');
  return cloudOptions();
}

/** Require a separate Cloud credential and reject inherited local connection overrides. */
export function cloudOptions(): HatchetModuleOptions {
  const token = process.env.HATCHET_CLOUD_TOKEN?.trim();
  if (!token)
    throw new Error('Set HATCHET_CLOUD_TOKEN for a disposable Cloud tenant');
  if (
    ['HOST_PORT', 'API_URL', 'TLS_STRATEGY'].some(
      (key) => process.env['HATCHET_CLIENT_' + key],
    )
  )
    throw new Error(
      'Unset HATCHET_CLIENT_HOST_PORT, HATCHET_CLIENT_API_URL and HATCHET_CLIENT_TLS_STRATEGY for Cloud tests',
    );
  const client = HatchetClient.init(resolveHatchetConfig({ token }));
  if (
    !client.config.api_url.startsWith('https://') ||
    client.config.tls_config.tls_strategy === 'none'
  )
    throw new Error('Cloud tests require HTTPS and gRPC TLS');
  const tenant = process.env.HATCHET_CLOUD_TENANT_ID;
  if (tenant && tenant !== client.tenantId)
    throw new Error('Unexpected Cloud tenant');
  return { client };
}
