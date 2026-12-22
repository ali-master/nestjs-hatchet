import { HatchetExecutionContext } from './context/execution.js';
import { HatchetStreams } from './services/streams.js';
import { HatchetHealthIndicator } from './services/health.js';
import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { Module, type DynamicModule } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import {
  HatchetFeatureModule,
  type HatchetFeatureOptions,
} from './hatchet-feature.module.js';
import { HATCHET_MODULE_OPTIONS } from './hatchet.constants.js';
import {
  ConfigurableModuleClass,
  type HatchetModuleRootOptions,
} from './hatchet.module-definition.js';
import type { HatchetModuleOptions } from './interfaces/hatchet-module-options.interface.js';
import { HatchetEndpoints } from './services/hatchet-endpoints.service.js';
import { HatchetExplorer } from './services/hatchet-explorer.service.js';
import { HatchetResources } from './services/hatchet-resources.service.js';
import { HatchetRegistry } from './services/hatchet-registry.service.js';
import { resolveHatchetConfig } from './utils/hatchet-config.js';

/** Connect Nest providers to Hatchet and manage workers for the application. */
@Module({
  imports: [DiscoveryModule],
  exports: [HatchetExecutionContext],
  providers: [
    HatchetHealthIndicator,
    HatchetStreams,
    HatchetExecutionContext,
    {
      provide: HatchetClient,
      inject: [HATCHET_MODULE_OPTIONS],
      useFactory: ({
        client,
        config,
        options,
        axiosConfig,
      }: HatchetModuleOptions) =>
        client ??
        HatchetClient.init(
          config && resolveHatchetConfig(config),
          options,
          axiosConfig,
        ),
    },
    HatchetExplorer,
    HatchetEndpoints,
    HatchetResources,
    HatchetRegistry,
  ],
})
export class HatchetModule extends ConfigurableModuleClass {
  /** Export a factory-built workflow for injection via @InjectWorkflow(). */
  static forFeature(options: HatchetFeatureOptions): DynamicModule {
    return HatchetFeatureModule.register(options);
  }

  /** Configure the shared client. Omit workers for a producer-only application. */
  static forRoot(options: HatchetModuleRootOptions = {}): DynamicModule {
    return super.forRoot({
      ...options,
      workerRefs: options.workerRefs ?? options.workers?.map((w) => w.name),
    });
  }
}
