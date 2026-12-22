import {
  type ConfigurableModuleAsyncOptions,
  ConfigurableModuleBuilder,
} from '@nestjs/common';
import type { HatchetModuleOptions } from './interfaces/hatchet-module-options.interface.js';
import { HATCHET_MODULE_OPTIONS } from './hatchet.constants.js';

import { HatchetStreams } from './services/streams.js';
import { HatchetHealthIndicator } from './services/health.js';
import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import {
  CONNECTION,
  connectionToken,
} from './decorators/inject-hatchet.decorator.js';
import { HatchetRegistry } from './services/hatchet-registry.service.js';
import { HatchetResources } from './services/hatchet-resources.service.js';
import { HatchetEndpoints } from './services/hatchet-endpoints.service.js';

import { type Reference, referenceProvider } from './references.js';
import { workerProvider } from './decorators/worker.js';
type Structure = {
  workerRefs?: string[];
  refs?: Reference[];
  isGlobal?: boolean;
  name?: string;
};
const services = [
  HatchetHealthIndicator,
  HatchetStreams,
  HatchetClient,
  HatchetRegistry,
  HatchetResources,
  HatchetEndpoints,
];

/** Configure the client, worker assignments and Nest module visibility. */
export type HatchetModuleRootOptions = HatchetModuleOptions & Structure;

/** Resolve root options through a Nest factory, class or existing provider. */
export type HatchetModuleAsyncOptions = ConfigurableModuleAsyncOptions<
  HatchetModuleOptions,
  'createHatchetOptions'
> &
  Structure;

/** Generate forRootAsync() with createHatchetOptions() as the factory contract. */
export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<HatchetModuleOptions>({
    moduleName: 'Hatchet',
    optionsInjectionToken: HATCHET_MODULE_OPTIONS,
  })
    .setClassMethodName('forRoot')
    .setFactoryMethodName('createHatchetOptions')
    .setExtras<Structure>(
      { isGlobal: false, name: undefined, refs: [], workerRefs: [] },
      (definition, { isGlobal, name, refs = [], workerRefs = [] }) => ({
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          ...workerRefs.map((worker) => workerProvider(worker, name)),
          ...refs.map((ref) => referenceProvider(ref, name)),
          { provide: CONNECTION, useValue: { name } },
          ...(name !== undefined
            ? services.map((useExisting) => ({
                provide: connectionToken(useExisting, name),
                useExisting,
              }))
            : []),
        ],
        exports: [
          ...(definition.exports ?? []),
          ...services.map((type) => connectionToken(type, name)),
          ...workerRefs.map((worker) => workerProvider(worker, name).provide),
          ...refs.map((ref) => referenceProvider(ref, name).provide),
        ],

        global: isGlobal,
      }),
    )
    .build();
