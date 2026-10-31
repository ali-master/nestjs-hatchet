import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { HatchetRegistry } from '@usex/nestjs-hatchet';
import { AppModule } from './app.module.js';
import type { GreetingInput, GreetingOutput } from './greeting.workflow.js';

const app = await NestFactory.createApplicationContext(AppModule);
app.enableShutdownHooks();
if (process.argv.includes('--once')) {
  try {
    const workflow = app
      .get(HatchetRegistry)
      .getWorkflow<GreetingInput, GreetingOutput>('greeting');
    console.log(await workflow.run({ name: ' NestJS ' }));
  } finally {
    await app.close();
  }

  // SDK 1.52 keeps the result stream open after the last result.
  process.exit(0);
}
