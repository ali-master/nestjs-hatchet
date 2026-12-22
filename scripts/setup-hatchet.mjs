import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const tenant = '707d0855-80ab-4e1f-a156-f1c4546cbf52';

/** Request a session only for administrative tests on the disposable full stack. */
async function dashboardSession(origin) {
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
  return cookie;
}

/** Share local credentials in memory with Vitest workers and clean up disposable stacks. */
export default async function setup(project) {
  const mode = project.viteConfig.mode;
  const labs = mode === 'hatchet-labs';
  const lite = mode === 'hatchet-lite';
  if (!labs && !lite && mode !== 'hatchet-local') return;
  const files = ['-f', lite ? 'compose.lite.yml' : 'compose.yml'];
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
  function endpoint(service, containerPort) {
    const match = /^(127\.0\.0\.1):(\d+)$/.exec(
      compose('port', service, containerPort),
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
    const api = lite
      ? endpoint('hatchet', '8888')
      : endpoint('dashboard', '80');
    const grpc = endpoint(lite ? 'hatchet' : 'engine', '7077');
    const session = labs
      ? await dashboardSession(`http://${api.host}:${api.port}`)
      : undefined;
    const admin = lite
      ? ['exec', '-T', 'hatchet', '/hatchet-admin']
      : [
          'run',
          '--rm',
          '--no-deps',
          '-T',
          'setup-config',
          '/hatchet/hatchet-admin',
        ];
    const token = compose(
      ...admin,
      'token',
      'create',
      '--config',
      lite ? '/config' : '/hatchet/config',
      '--tenant-id',
      tenant,
      '--expiresIn',
      '1h',
    );
    if (!token) throw new Error('Local test token missing');
    project.provide('localHatchet', {
      token,
      host: api.host,
      grpcPort: grpc.port,
      apiPort: api.port,
      session,
    });
    return cleanup;
  } catch (error) {
    cleanup();
    throw error;
  }
}
