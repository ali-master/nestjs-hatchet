import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  type HatchetEvent,
  HatchetRegistry,
  OnTaskCompleted,
} from '@usex/nestjs-hatchet';
import { HatchetMockClient, runTask } from '@usex/nestjs-hatchet/testing';
import { Check } from './schema.js';
import { replay, testing } from './mock.js';

/** Collect successful handler invocations for the demonstration. */
class Audit {
  readonly completed: string[] = [];

  @OnTaskCompleted()
  record(event: HatchetEvent) {
    this.completed.push(event.name);
  }
}

/** Run local handlers and producer mocks in the same standalone Nest app. */
@Module({ imports: [testing], providers: [Check, Audit] })
class DemoModule {}

const app = await NestFactory.createApplicationContext(DemoModule, {
  logger: false,
  abortOnError: false,
});
try {
  const registry = app.get(HatchetRegistry);
  const order = await runTask(
    registry,
    'check',
    'check',
    { id: 'order-42' },
    {},
  );
  assert.deepEqual(order, { id: 'order-42' });
  assert.deepEqual(app.get(Audit).completed, ['check']);
  const client = app.get(HatchetMockClient);
  const receipt = await replay(client);
  assert.deepEqual(receipt, { ok: true });
  assert.equal(client.history.length, 2);
  console.log({
    order,
    receipt,
    attempts: client.history.length,
    completed: app.get(Audit).completed,
  });
} finally {
  await app.close();
}
