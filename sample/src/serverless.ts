import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { StandaloneTask } from '@usex/nestjs-hatchet';
import { HatchetServerlessModule } from '@usex/nestjs-hatchet/serverless';
import { mountHatchet } from '@usex/nestjs-hatchet/serverless/node';

/** Expose one stateless action for testing a registered endpoint. */
@Injectable()
class Echo {
  /** Return only the message field from the operator payload. */
  @StandaloneTask({ name: 'nest-serverless-echo', hatchetClient: false })
  echo({ message }: { message: string }) {
    return { message };
  }
}

/** Run without a background worker or an engine API token. */
@Module({ imports: [HatchetServerlessModule], providers: [Echo] })
class EndpointModule {}

const secret = process.env.HATCHET_SIGNING_SECRET;
if (!secret || secret.trim().length < 32)
  throw new Error('Set HATCHET_SIGNING_SECRET to at least 32 characters');
const app = process.argv.includes('--fastify')
  ? await NestFactory.create(EndpointModule, new FastifyAdapter())
  : await NestFactory.create(EndpointModule);
mountHatchet(app, {
  workflows: ['nest-serverless-echo'],
  secret,
  endpointId: process.env.HATCHET_ENDPOINT_ID || undefined,
  durable: false,
});
app.enableShutdownHooks();
await app.listen(
  Number(process.env.PORT ?? 3000),
  process.env.HOST ?? '127.0.0.1',
);
