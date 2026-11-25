import {
  type ConfigurableModuleAsyncOptions,
  ConfigurableModuleBuilder,
} from '@nestjs/common';
import type { HatchetModuleOptions } from './interfaces/hatchet-module-options.interface.js';
import { HATCHET_MODULE_OPTIONS } from './hatchet.constants.js';

type Structure = { isGlobal?: boolean };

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
    .setExtras<Structure>({ isGlobal: false }, (definition, { isGlobal }) => ({
      ...definition,
      global: isGlobal,
    }))
    .build();
