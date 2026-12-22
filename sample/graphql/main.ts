import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { AppModule } from './app.js';

if (process.stdin.isTTY)
  throw new Error('Use npm run sample:graphql or pipe a local token to stdin');
const token = readFileSync(0, 'utf8');
const driver = process.argv.includes('--mercurius') ? 'mercurius' : 'apollo';
const adapter =
  driver === 'mercurius' || process.argv.includes('--fastify')
    ? new FastifyAdapter()
    : new ExpressAdapter();
const app = await NestFactory.create(
  AppModule.register(driver, { config: { token } }),
  adapter,
);
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
console.log(`GraphQL is listening at ${await app.getUrl()}/graphql`);
