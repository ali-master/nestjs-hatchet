import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const tenant = '707d0855-80ab-4e1f-a156-f1c4546cbf52';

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

/** Share local credentials in memory with Vitest workers and clean up disposable stacks. */
export default async function setup(project) {
  const mode = project.viteConfig.mode;
  const labs = mode === 'hatchet-labs';
  if (!labs && mode !== 'hatchet-local') return;
  const files = ['-f', 'compose.yml'];
  if (labs)
    files.push(
      '-p',
      'nest-hatchet-labs-' + randomUUID(),
      '-f',
      'compose.labs.yml',
    );

  /** Run Compose against this test target only. */
  function compose(...args) {
    return execFileSync('docker', ['compose', ...files, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    }).trim();
  }

  /** Accept only loopback ports before sending credentials. */
  function endpoint(containerPort) {
    const match = /^(127\.0\.0\.1):(\d+)$/.exec(
      compose('port', 'hatchet', containerPort),
    );
    if (!match) throw new Error('Expected a local Hatchet test port');
    return { host: match[1], port: Number(match[2]) };
  }

  /** Never remove the persistent development volumes. */
  function cleanup() {
    if (labs) compose('down', '--volumes');
  }

  try {
    compose('up', '-d', '--wait');
    let session;
    if (labs) {
      const { host, port } = endpoint('8888');
      session = await enableLabs(`http://${host}:${port}`);
      // Refresh cached permissions before the first stream write.
      compose('restart', 'hatchet');
      compose('up', '-d', '--wait');
    }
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
    const api = endpoint('8888');
    project.provide('localHatchet', {
      token,
      host: api.host,
      grpcPort: endpoint('7077').port,
      apiPort: api.port,
      session,
    });
    return cleanup;
  } catch (error) {
    cleanup();
    throw error;
  }
}
