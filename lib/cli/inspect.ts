import 'reflect-metadata';
import { Module, type Provider } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { declarations } from '@hatchet-dev/typescript-sdk/edge';
import { HatchetRegistry } from '../services/hatchet-registry.service.js';
import { HatchetModule } from '../hatchet.module.js';
import type { HatchetWorkerOptions } from '../interfaces/hatchet-module-options.interface.js';

export interface Inspection {
  providers: Provider[];
  workers?: HatchetWorkerOptions[];
  connection?: string;
}
/** Load trusted providers with the real Nest discovery rules and no engine. */
export async function inspect({ providers, workers, connection }: Inspection) {
  if (!Array.isArray(providers))
    throw Error(
      'Export default {providers:[...]} from a compiled inspection module',
    );
  @Module({
    imports: [
      HatchetModule.forRoot({
        client: declarations() as HatchetClient,
        autoStart: false,
        workers,
        name: connection,
      }),
    ],
    providers,
  })
  class InspectionModule {}
  const app = await NestFactory.createApplicationContext(InspectionModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    const workflows = app.get(HatchetRegistry).describe();
    if (!workflows.length) throw Error('No matching workflows discovered');
    return workflows;
  } finally {
    await app.close();
  }
}
export { renderGraph } from './graph.js';
