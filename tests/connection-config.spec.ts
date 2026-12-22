import { Test } from '@nestjs/testing';
import {
  HatchetClient,
  HatchetModule,
  type HatchetConnectionOptions,
} from '../lib/index.js';
import { resolveHatchetConfig } from '../lib/utils/hatchet-config.js';

/** Build a routing fixture without credentials or network calls. */
function fixtureToken(host: string, url: string) {
  const claims = Buffer.from(
    JSON.stringify({
      sub: 'test-tenant',
      server_url: url,
      grpc_broadcast_address: host,
    }),
  ).toString('base64url');
  return `test.${claims}.fixture`;
}

const token = fixtureToken('remote.invalid:443', 'https://remote.invalid');

afterEach(() => vi.unstubAllEnvs());

it.each([
  ['localhost:7077', 'http://localhost:8888', 'none'],
  ['remote.invalid:443', 'https://remote.invalid', 'tls'],
  ['[::1]:7077', 'https://[::1]:8888', 'tls'],
])(
  'uses token addresses and transport defaults for %s despite inherited settings',
  async (host_port, api_url, tls_strategy) => {
    const token = fixtureToken(host_port, api_url);
    vi.stubEnv('HATCHET_CLIENT_HOST_PORT', 'wrong.invalid:1');
    vi.stubEnv('HATCHET_CLIENT_API_URL', 'http://wrong.invalid');
    vi.stubEnv('HATCHET_CLIENT_RETRIER_MAX_ATTEMPTS', 'invalid');
    vi.stubEnv('HATCHET_CLIENT_NAMESPACE', 'wrong');
    const app = await Test.createTestingModule({
      imports: [HatchetModule.forRoot({ config: { token: token + '\n' } })],
    }).compile();
    try {
      expect(app.get(HatchetClient).config).toMatchObject({
        token,
        host_port,
        api_url,
        tls_config: { tls_strategy },
        namespace: '',
        healthcheck: { enabled: false, port: 8001 },
        log_level: 'INFO',
        grpc_max_recv_message_length: 4194304,
        grpc_max_send_message_length: 4194304,
        retrier: { maxAttempts: 8, initialInterval: 0.1, maxJitter: 100 },
        otel: {
          excludedAttributes: [],
          includeTaskNameInSpanName: false,
          individualRunSpansForBulkRun: false,
        },
      });
    } finally {
      await app.close();
    }
  },
);

it('merges nested overrides from forRootAsync without changing the input', async () => {
  const config: HatchetConnectionOptions = {
    token,
    host_port: 'worker.invalid:443',
    tls_config: { server_name: 'worker.invalid' },
    namespace: 'team_',
    healthcheck: { port: 9010 },
    log_level: 'WARN',
    grpc_max_recv_message_length: 8192,
    grpc_max_send_message_length: 16384,
    retrier: { maxAttempts: 3, maxJitter: 0 },
    otel: { excludedAttributes: ['input'], includeTaskNameInSpanName: true },
  };
  const before = structuredClone(config);
  const app = await Test.createTestingModule({
    imports: [
      HatchetModule.forRootAsync({ useFactory: async () => ({ config }) }),
    ],
  }).compile();
  try {
    expect(app.get(HatchetClient).config).toMatchObject({
      ...config,
      api_url: 'https://remote.invalid',
      tls_config: { ...config.tls_config, tls_strategy: 'tls' },
      healthcheck: { enabled: false, port: 9010 },
      retrier: { maxAttempts: 3, initialInterval: 0.1, maxJitter: 0 },
      otel: { ...config.otel, individualRunSpansForBulkRun: false },
    });
    expect(config).toEqual(before);
  } finally {
    await app.close();
  }
});

it('uses explicit addresses before local port defaults and forwards partial options', () => {
  const config = resolveHatchetConfig({
    token,
    host: '127.0.0.1',
    grpcPort: 17077,
    apiPort: 18888,
    api_url: 'https://localhost:9000',
    tls_config: { tls_strategy: 'tls' },
    healthcheck: { enabled: true },
    otel: { individualRunSpansForBulkRun: true },
    retrier: { initialInterval: 0.2 },
  });
  expect(config).toMatchObject({
    host_port: '127.0.0.1:17077',
    api_url: 'https://localhost:9000',
    tls_config: { tls_strategy: 'tls' },
    healthcheck: { enabled: true, port: 8001 },
    otel: { individualRunSpansForBulkRun: true, excludedAttributes: [] },
    retrier: { maxAttempts: 8, initialInterval: 0.2, maxJitter: 100 },
  });
  expect(config).not.toHaveProperty('grpcPort');
  expect(config).not.toHaveProperty('host');
});

it('rejects empty credentials and invalid ports before SDK initialization', () => {
  expect(() => resolveHatchetConfig({ token: '  ' })).toThrow('token');
  for (const port of [0, -1, 1.5, 65536, NaN]) {
    expect(() => resolveHatchetConfig({ token, apiPort: port })).toThrow(
      'ports',
    );
    expect(() => resolveHatchetConfig({ token, grpcPort: port })).toThrow(
      'ports',
    );
  }
});

it('rejects plaintext Cloud connections and missing routing hints', () => {
  expect(() =>
    resolveHatchetConfig({ token, api_url: 'http://localhost' }),
  ).toThrow('HTTPS');
  expect(() =>
    resolveHatchetConfig({ token, tls_config: { tls_strategy: 'none' } }),
  ).toThrow('TLS');
  expect(() => resolveHatchetConfig({ token: 'test.e30.fixture' })).toThrow(
    'host_port',
  );
});

it('uses a supplied hostname for both connections and defaults the missing port', () => {
  expect(
    resolveHatchetConfig({ token, host: 'localhost', apiPort: 18888 }),
  ).toMatchObject({
    host_port: 'localhost:7077',
    api_url: 'http://localhost:18888',
    tls_config: { tls_strategy: 'none' },
  });
});

it.each(['hatchet.example.com', '192.168.10.8'])(
  'uses TLS for a shared remote host %s',
  (host) => {
    expect(
      resolveHatchetConfig({ token, host, grpcPort: 17077 }),
    ).toMatchObject({
      host_port: `${host}:17077`,
      api_url: `https://${host}:8888`,
      tls_config: { tls_strategy: 'tls' },
    });
  },
);

it.each(['::1', '[::1]'])('formats the IPv6 host %s once', (host) => {
  expect(resolveHatchetConfig({ token, host })).toMatchObject({
    host_port: '[::1]:7077',
    api_url: 'http://[::1]:8888',
  });
});

it('preserves the separate token addresses and API path on port overrides', () => {
  const token = fixtureToken(
    'grpc.example.com:443',
    'https://api.example.com/hatchet',
  );
  expect(
    resolveHatchetConfig({ token, grpcPort: 7077, apiPort: 8888 }),
  ).toMatchObject({
    host_port: 'grpc.example.com:7077',
    api_url: 'https://api.example.com:8888/hatchet',
  });
  expect(resolveHatchetConfig({ token, apiPort: 8888 }).host_port).toBe(
    'grpc.example.com:443',
  );
});

it.each(['', 'https://host', 'host:1234', 'user@host', 'host/path'])(
  'rejects invalid shared host %s',
  (host) => {
    expect(() => resolveHatchetConfig({ token, host })).toThrow('host');
  },
);

it('accepts explicit addresses when the token has no routing hints', () => {
  const addresses = {
    host_port: 'localhost:7077',
    api_url: 'http://localhost:8888',
  };
  expect(
    resolveHatchetConfig({ token: 'test.e30.fixture', ...addresses }),
  ).toMatchObject(addresses);
});
