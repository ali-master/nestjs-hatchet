import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { AppModule } from './app.js';

const driver = process.argv.includes('--mercurius') ? 'mercurius' : 'apollo';
const adapter =
  driver === 'mercurius' || process.argv.includes('--fastify')
    ? new FastifyAdapter()
    : new ExpressAdapter();
const app = await NestFactory.create(AppModule.register(driver), adapter);
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
console.log(`GraphQL is listening at ${await app.getUrl()}/graphql`);
