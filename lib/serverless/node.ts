import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  nodeHandler,
  type NodeListener,
  type NodeOptions,
} from '@hatchet-dev/serverless/node';
import { HatchetServerless } from './hatchet-serverless.service.js';

export type HatchetNodeOptions = Omit<NodeOptions, 'workflows'> & {
  workflows: readonly string[];
};

/** Mount before app.init() so signature verification sees the original request bytes. */
export function mountHatchet(
  app: INestApplication,
  { workflows, ...options }: HatchetNodeOptions,
): NodeListener {
  const type = app.getHttpAdapter().getType();
  if (type !== 'express' && type !== 'fastify')
    throw new Error('mountHatchet requires the Express or Fastify adapter');
  const handler = nodeHandler({
    ...options,
    workflows: app.get(HatchetServerless).select(workflows),
  });
  if (type === 'fastify') {
    const fastify = (app as NestFastifyApplication)
      .getHttpAdapter()
      .getInstance();
    // Hand only SDK routes to Node before Fastify consumes the signed body.
    fastify.addHook('onRequest', (request, reply, done) => {
      if (!handler.matches(request.raw)) return done();
      reply.hijack();
      handler(request.raw, reply.raw);
    });
  } else {
    app.use(handler);
  }
  if (options.durable !== false) {
    const server: Server = app.getHttpServer();
    server.on('upgrade', handler.upgrade);
    server.once('close', () => server.off('upgrade', handler.upgrade));
  }
  return handler;
}
