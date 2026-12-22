import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const project = 'nest-hatchet-labs-' + randomUUID();
const tenant = '707d0855-80ab-4e1f-a156-f1c4546cbf52';

/** Target only the temporary project, including during cleanup. */
function compose(...args) {
  return execFileSync(
    'docker',
    [
      'compose',
      '-p',
      project,
      '-f',
      'compose.yml',
      '-f',
      'compose.labs.yml',
      ...args,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  ).trim();
}

/** Resolve a dynamically allocated loopback port on the test host. */
function address(port) {
  const local = compose('port', 'hatchet', port);
  if (!/^127\.0\.0\.1:\d+$/.test(local))
    throw new Error('Expected a local Hatchet test port');
  return local;
}

/** Opt in through the disposable tenant's dashboard session. API tokens cannot change Labs settings. */
async function enableLabs(origin) {
  const headers = { 'content-type': 'application/json', origin };
  const login = await fetch(origin + '/api/v1/users/login', {
    method: 'POST',
    headers,
    redirect: 'error',
    body: JSON.stringify({
      email: 'admin@example.com',
      password: 'Admin123!!',
    }),
  });
  if (!login.ok)
    throw new Error(`Local Hatchet login failed (${login.status})`);
  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  if (!cookie) throw new Error('Local Hatchet session missing');
  const flags = await fetch(`${origin}/api/v1/tenants/${tenant}/entitlements`, {
    method: 'PATCH',
    headers: { ...headers, cookie },
    redirect: 'error',
    body: JSON.stringify({
      durableStreams: true,
      serverlessOperator: true,
      sandboxOperator: true,
    }),
  });
  if (!flags.ok) throw new Error(`Could not enable Labs (${flags.status})`);
  return cookie;
}

try {
  compose('up', '-d', '--wait');
  const session = await enableLabs('http://' + address('8888'));
  // Refresh the engine's cached tenant permissions before the first stream write.
  compose('restart', 'hatchet');
  compose('up', '-d', '--wait');
  const token = compose(
    'exec',
    '-T',
    'hatchet',
    '/hatchet-admin',
    'token',
    'create',
    '--config',
    '/config',
    '--tenant-id',
    tenant,
    '--expiresIn',
    '1h',
  );
  if (!token) throw new Error('Local test token missing');
  const result = spawnSync('vitest', ['run'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      HATCHET_CLIENT_TOKEN: token,
      HATCHET_CLIENT_HOST_PORT: address('7077'),
      HATCHET_CLIENT_API_URL: 'http://' + address('8888'),
      HATCHET_CLIENT_TLS_STRATEGY: 'none',
      HATCHET_TEST_CLOUD: '0',
      HATCHET_LABS_SESSION: session,
      HATCHET_LIVE_TEST: '1',
      HATCHET_DYNAMIC_DAG_TEST: '1',
      HATCHET_STREAMS_TEST: '1',
      HATCHET_ENDPOINTS_TEST: '1',
      HATCHET_SANDBOX_TEST: '0',
    },
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  compose('down', '--volumes');
}
