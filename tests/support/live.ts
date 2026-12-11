import { HatchetClient, type HatchetModuleOptions } from '../../lib/index.js';

/** Require a separate Cloud credential and reject inherited local connection overrides. */
export function liveOptions(): HatchetModuleOptions {
  if (process.env.HATCHET_TEST_CLOUD !== '1') return {};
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
  const client = HatchetClient.init({ token });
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
