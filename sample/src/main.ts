import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { HatchetRegistry, HatchetResources } from '@usex/nestjs-hatchet';
import { BatchModule, type Item } from './advanced/batch.js';
import { type Order, OrdersModule } from './advanced/orders.js';
import { scheduleGreetings } from './advanced/scheduling.js';
import { AppModule } from './app.module.js';
import { HelloModule } from './basic/hello.js';
import { Dashboard, OverviewModule } from './basic/overview.js';
import type { GreetingInput, GreetingOutput } from './greeting.workflow.js';

const examples = {
  hello: HelloModule,
  overview: OverviewModule,
  orders: OrdersModule,
  batch: BatchModule,
  schedule: AppModule,
  '--once': AppModule,
  worker: AppModule,
};

/** Bootstrap only the selected module and close one-shot workers before exiting. */
async function run(example: keyof typeof examples) {
  const app = await NestFactory.createApplicationContext(examples[example], {
    abortOnError: false,
    logger: false,
  });
  app.enableShutdownHooks();
  if (example === 'worker') return;
  try {
    const registry = app.get(HatchetRegistry);
    switch (example) {
      case 'hello':
        return await registry
          .getTask<GreetingInput, { message: string }>('hello')
          .run({ name: 'NestJS' });
      case 'overview':
        return await app.get(Dashboard).snapshot();
      case 'orders':
        return await registry
          .getWorkflow<Order>('sample-checkout')
          .run({ id: 'order-42', prices: [1200, 350] });
      case 'batch':
        return await registry
          .getWorkflow<Item, { cents: number }>('sample-quote')
          .run([
            { sku: 'coffee', quantity: 1 },
            { sku: 'tea', quantity: 2 },
            { sku: 'coffee', quantity: 3 },
          ]);
      case 'schedule':
        return await scheduleGreetings(registry, app.get(HatchetResources));
      case '--once':
        return await registry
          .getWorkflow<GreetingInput, GreetingOutput>('greeting')
          .run({ name: ' NestJS ' });
    }
  } finally {
    await app.close();
  }
}

const example = process.argv[2] ?? 'worker';
if (!Object.hasOwn(examples, example)) {
  console.error('Choose one of', Object.keys(examples).join(', '));
  process.exit(1);
}
try {
  const result = await run(example as keyof typeof examples);
  if (example !== 'worker') {
    console.log(result);
    // SDK 1.52 keeps the result stream open after the last result.
    process.exit(0);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Sample failed');
  process.exit(1);
}
