import { HatchetExecutionContext } from '../context/execution.js';
import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { HatchetExplorer } from '../services/hatchet-explorer.service.js';
import { HatchetServerless } from './hatchet-serverless.service.js';

/** Discover Nest tasks without requiring worker credentials or opening gRPC connections. */
@Module({
  imports: [DiscoveryModule],
  providers: [HatchetExecutionContext, HatchetExplorer, HatchetServerless],
  exports: [HatchetExecutionContext, HatchetServerless],
})
export class HatchetServerlessModule {}
