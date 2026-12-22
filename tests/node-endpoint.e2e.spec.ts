import { FastifyAdapter } from '@nestjs/platform-fastify';
import { ExpressAdapter } from '@nestjs/platform-express';
import { classifyResponse } from '@hatchet-dev/serverless/testing';
import { mountHatchet } from '../lib/serverless/node.js';
import { endpointModule } from './fixtures/serverless.js';
import { endpointId, secret, signedRequest } from './support/signed-request.js';

it.each([
  ['Express', ExpressAdapter],
  ['Fastify', FastifyAdapter],
] as const)(
  '%s handles signed bytes, passes other routes through and unbinds upgrades',
  async (_, Adapter) => {
    const moduleRef = await endpointModule();
    const app = moduleRef.createNestApplication(new Adapter());
    const server = app.getHttpServer();
    const handler = mountHatchet(app, {
      workflows: ['math'],
      secret,
      endpointId,
      basePath: '/jobs',
    });
    await app.listen(0, '127.0.0.1');
    try {
      const url = await app.getUrl();
      expect(
        (await fetch(await signedRequest(url + '/jobs/healthcheck'))).status,
      ).toBe(200);
      expect(
        (
          await fetch(
            await signedRequest(url + '/jobs/trigger', { key: 'bad' }),
          )
        ).status,
      ).toBe(401);
      expect(
        await classifyResponse(
          await fetch(await signedRequest(url + '/jobs/trigger')),
        ),
      ).toMatchObject({ status: 'completed', output: { value: 6 } });
      expect((await fetch(url + '/other')).status).toBe(404);
      expect(server.listeners('upgrade')).toContain(handler.upgrade);
    } finally {
      await app.close();
    }
    expect(server.listeners('upgrade')).not.toContain(handler.upgrade);
  },
);
