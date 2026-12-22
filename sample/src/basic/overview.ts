import { Injectable, Module } from '@nestjs/common';
import { HatchetModule, HatchetResources } from '@usex/nestjs-hatchet';
import { config } from '../local.js';

/** Inspect a tenant without registering a worker. */
@Injectable()
export class Dashboard {
  constructor(private readonly hatchet: HatchetResources) {}

  /** Combine one hour of task counts with a bounded page of recent run IDs. */
  async snapshot() {
    const since = new Date(Date.now() - 3_600_000);
    const [tenant, overview, runs] = await Promise.all([
      this.hatchet.tenants.current(),
      this.hatchet.overview({ since: since.toISOString() }),
      this.hatchet.runs.list({ since, limit: 5 }),
    ]);
    return {
      tenant: tenant.name,
      statuses: overview.statuses,
      recentRuns: runs.rows.map((run) => run.metadata.id),
    };
  }
}

/** Omit workers for a read-only application. */
@Module({
  imports: [HatchetModule.forRoot({ config })],
  providers: [Dashboard],
})
export class OverviewModule {}
