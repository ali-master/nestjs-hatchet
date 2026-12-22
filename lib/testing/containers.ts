import type { HatchetConnectionOptions } from '../interfaces/hatchet-module-options.interface.js';
/** Start disposable Lite and PostgreSQL instances. Requires the optional testcontainers package. */
export async function startHatchetContainer(
  image = 'ghcr.io/hatchet-dev/hatchet/hatchet-lite:v0.123.4',
) {
  const { GenericContainer, Network, Wait } = await import('testcontainers');
  const network = await new Network().start();
  const clean: Array<() => Promise<unknown>> = [() => network.stop()];
  async function stop() {
    const errors: unknown[] = [];
    for (const release of clean.splice(0))
      try {
        await release();
      } catch (e) {
        errors.push(e);
      }
    if (errors.length)
      throw new AggregateError(errors, 'Container cleanup failed');
  }
  try {
    const pg = await new GenericContainer('postgres:15-alpine')
      .withEnvironment({
        POSTGRES_PASSWORD: 'hatchet',
        POSTGRES_USER: 'hatchet',
        POSTGRES_DB: 'hatchet',
      })
      .withNetwork(network)
      .withNetworkAliases('db')
      .withWaitStrategy(
        Wait.forLogMessage(/database system is ready to accept connections/, 2),
      )
      .start();
    clean.unshift(() => pg.stop());
    const server = await new GenericContainer(image)
      .withNetwork(network)
      .withEnvironment({
        DATABASE_URL:
          'postgresql://hatchet:hatchet@db:5432/hatchet?sslmode=disable',
        SERVER_GRPC_BIND_ADDRESS: '0.0.0.0',
        SERVER_GRPC_INSECURE: 't',
        SERVER_GRPC_BROADCAST_ADDRESS: 'localhost:7077',
        SERVER_URL: 'http://localhost:8888',
        SERVER_AUTH_COOKIE_DOMAIN: 'localhost',
        SERVER_AUTH_COOKIE_INSECURE: 't',
        SERVER_AUTH_SET_EMAIL_VERIFIED: 't',
        SERVER_INTERNAL_CLIENT_INTERNAL_GRPC_BROADCAST_ADDRESS:
          'localhost:7077',
      })
      .withExposedPorts(7077, 8888)
      .withWaitStrategy(Wait.forHttp('/api/v1/meta', 8888))
      .withStartupTimeout(120000)
      .start();
    clean.unshift(() => server.stop());
    const result = await server.exec([
      '/hatchet-admin',
      'token',
      'create',
      '--config',
      '/config',
      '--tenant-id',
      '707d0855-80ab-4e1f-a156-f1c4546cbf52',
      '--expiresIn',
      '1h',
    ]);
    if (result.exitCode || !result.stdout.trim())
      throw new Error('Test token creation failed');
    const config: HatchetConnectionOptions = {
      token: result.stdout.trim(),
      host: server.getHost(),
      apiPort: server.getMappedPort(8888),
      grpcPort: server.getMappedPort(7077),
      tls_config: { tls_strategy: 'none' },
    };
    return { config, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
