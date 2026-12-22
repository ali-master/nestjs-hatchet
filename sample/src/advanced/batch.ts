import { Injectable, Module } from '@nestjs/common';
import { HatchetModule, StandaloneBatchTask } from '@usex/nestjs-hatchet';
import { config } from '../local.js';

export type Item = { sku: string; quantity: number };

/** Resolve several orders in one catalog lookup. */
@Injectable()
class Catalog {
  /** Share the lookup across runs while preserving each task run ID. */
  @StandaloneBatchTask({
    name: 'sample-quote',
    batch: { maxSize: 3, maxInterval: '1s' },
  })
  quote(items: Record<string, Item>) {
    const centsBySku = new Map([
      ['coffee', 320],
      ['tea', 200],
    ]);
    return Object.fromEntries(
      Object.entries(items).map(([id, { sku, quantity }]) => {
        const price = centsBySku.get(sku);
        if (price === undefined) throw new Error(`Unknown SKU: ${sku}`);
        return [id, { cents: price * quantity }];
      }),
    );
  }
}

/** Allow three independent workflow runs to fill one batch. */
@Module({
  imports: [
    HatchetModule.forRoot({
      config,
      workers: [{ name: 'catalog-worker', slots: 3 }],
    }),
  ],
  providers: [Catalog],
})
export class BatchModule {}
