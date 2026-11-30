import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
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
  if (app.getHttpAdapter().getType() !== 'express')
    throw new Error('mountHatchet requires the Express adapter');
  const handler = nodeHandler({
    ...options,
    workflows: app.get(HatchetServerless).select(workflows),
  });
  app.use(handler);
  if (options.durable !== false) {
    const server: Server = app.getHttpServer();
    server.on('upgrade', handler.upgrade);
    server.once('close', () => server.off('upgrade', handler.upgrade));
  }
  return handler;
}
