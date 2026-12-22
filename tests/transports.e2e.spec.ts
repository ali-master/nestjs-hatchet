// Load Nest core before the optional adapters so Nest 11 registers its socket module.
import '@nestjs/core';
import type { AddressInfo, Server } from 'node:net';
import { Body, Controller, Post } from '@nestjs/common';
import {
  ClientProxyFactory,
  MessagePattern,
  Payload,
  Transport,
  type MicroserviceOptions,
} from '@nestjs/microservices';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { ExpressAdapter } from '@nestjs/platform-express';
import { WsAdapter } from '@nestjs/platform-ws';
import { Test } from '@nestjs/testing';
import {
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { firstValueFrom, timeout } from 'rxjs';
import {
  HatchetClient,
  HatchetModule,
  HatchetResources,
  InjectHatchet,
  StandaloneTask,
} from '../lib/index.js';
import { HatchetServerlessModule } from '../lib/serverless/index.js';
import { mountHatchet } from '../lib/serverless/node.js';
import { createTestClient } from '../lib/testing/index.js';
import { secret, signedRequest } from './support/signed-request.js';

/** Exercise HTTP and RPC in apps sharing the same module configuration. */
@Controller()
class Producer {
  constructor(private readonly resources: HatchetResources) {}

  /** Verify that Nest still parses JSON outside the signed routes. */
  @Post('jobs/submit')
  async submit(@Body() input: { value: number }) {
    await this.resources.events.push('job:submitted', input);
    return input;
  }

  /** Route an RPC payload to the same event publisher. */
  @MessagePattern('submit')
  queue(@Payload() input: { value: number }) {
    return this.submit(input);
  }
}

/** Share the HTTP server between a Nest gateway and the signed endpoint. */
@WebSocketGateway({ path: '/socket' })
class Gateway {
  constructor(@InjectHatchet() private readonly client: HatchetClient) {}

  /** Publish one event and return a WebSocket acknowledgement. */
  @SubscribeMessage('submit')
  async submit(@MessageBody() input: { value: number }) {
    await this.client.events.push('job:submitted', input);
    return { event: 'queued', data: input };
  }

  /** Expose a separate action through the signed route. */
  @StandaloneTask({ name: 'probe', hatchetClient: false })
  probe() {
    return { ok: true };
  }
}

it.each([
  ['Express', ExpressAdapter],
  ['Fastify', FastifyAdapter],
] as const)(
  '%s keeps REST and WebSocket traffic separate from Hatchet',
  async (_, Adapter) => {
    const push = vi.fn();
    const moduleRef = await Test.createTestingModule({
      imports: [HatchetModule.forRoot(), HatchetServerlessModule],
      controllers: [Producer],
      providers: [Gateway],
    })
      .overrideProvider(HatchetClient)
      .useValue(Object.assign(createTestClient(), { events: { push } }))
      .compile();
    const app = moduleRef.createNestApplication(new Adapter());
    app.useWebSocketAdapter(new WsAdapter(app));
    mountHatchet(app, { workflows: ['probe'], secret, basePath: '/jobs' });
    await app.listen(0, '127.0.0.1');
    try {
      const url = await app.getUrl();
      const response = await fetch(url + '/jobs/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"value":7}',
      });
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ value: 7 });
      expect(push).toHaveBeenCalledWith('job:submitted', { value: 7 });
      expect(
        (await fetch(await signedRequest(url + '/jobs/healthcheck'))).status,
      ).toBe(200);
      expect(app.getHttpServer().listenerCount('upgrade')).toBeGreaterThan(1);
      const socket = new WebSocket(url.replace('http:', 'ws:') + '/socket');
      try {
        const result = await new Promise((resolve, reject) => {
          socket.onopen = () =>
            socket.send(
              JSON.stringify({ event: 'submit', data: { value: 8 } }),
            );
          socket.onmessage = ({ data }) => resolve(JSON.parse(data));
          socket.onerror = () =>
            reject(new Error('WebSocket connection failed'));
        });
        expect(result).toEqual({ event: 'queued', data: { value: 8 } });
        expect(push).toHaveBeenLastCalledWith('job:submitted', { value: 8 });
      } finally {
        socket.close();
      }
    } finally {
      await app.close();
    }
  },
);

it('injects Hatchet into a TCP microservice without an HTTP adapter', async () => {
  const push = vi.fn();
  const moduleRef = await Test.createTestingModule({
    imports: [HatchetModule.forRoot()],
    controllers: [Producer],
  })
    .overrideProvider(HatchetClient)
    .useValue(Object.assign(createTestClient(), { events: { push } }))
    .compile();
  const host = '127.0.0.1';
  const app = moduleRef.createNestMicroservice<MicroserviceOptions>({
    transport: Transport.TCP,
    options: { host, port: 0 },
  });
  await app.listen();
  try {
    const { port } = app.unwrap<Server>().address() as AddressInfo;
    const client = ClientProxyFactory.create({
      transport: Transport.TCP,
      options: { host, port },
    });
    try {
      const input = { value: 9 };
      expect(
        await firstValueFrom(client.send('submit', input).pipe(timeout(5000))),
      ).toEqual(input);
      expect(push).toHaveBeenCalledWith('job:submitted', input);
    } finally {
      await client.close();
    }
  } finally {
    await app.close();
  }
});
