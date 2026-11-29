import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { HatchetExplorer } from '../services/hatchet-explorer.service.js';
import { HatchetServerless } from './hatchet-serverless.service.js';

/** Discover Nest tasks without requiring worker credentials or opening gRPC connections. */
@Module({
  imports: [DiscoveryModule],
  providers: [HatchetExplorer, HatchetServerless],
  exports: [HatchetServerless],
})
export class HatchetServerlessModule {}
