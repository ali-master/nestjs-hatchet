import { Injectable, Module } from '@nestjs/common';
import {
  type DurableContext,
  DurableTask,
  HatchetModule,
  StandaloneTask,
  Task,
  Workflow,
} from '@usex/nestjs-hatchet';
import { config } from '../local.js';

export type Order = { id: string; prices: number[] };
type Total = { cents: number };
type Receipt = { receipt: string };

/** A separately callable child task that can be retried safely. */
@Injectable()
class Receipts {
  /** Derive a stable receipt from the order and total. */
  @StandaloneTask({ name: 'sample-receipt', retries: 2 })
  issue({ id, cents }: Total & { id: string }): Receipt {
    return { receipt: `${id}: ${cents} cents` };
  }
}

/** Join two independent checks before issuing a receipt. */
@Workflow({ name: 'sample-checkout' })
class Checkout {
  /** Reject invalid line items before the receipt stage. */
  @Task()
  validate({ id, prices }: Order) {
    if (
      !id ||
      !prices.length ||
      prices.some((price) => !Number.isSafeInteger(price) || price < 0)
    )
      throw new Error('Expected an order ID and non-negative prices in cents');
    return { id };
  }

  /** Calculate the order total in integer cents. */
  @Task()
  total({ prices }: Order): Total {
    const cents = prices.reduce((sum, value) => sum + value, 0);
    if (!Number.isSafeInteger(cents))
      throw new Error('Order total exceeds safe integer range');
    return { cents };
  }

  /** Resume after a short hold and wait for the child run. */
  @DurableTask({ parents: ['validate', 'total'] })
  async finalize(_input: Order, ctx: DurableContext<Order>) {
    const { id } = await ctx.parentOutput<{ id: string }>('validate');
    const { cents } = await ctx.parentOutput<Total>('total');
    await ctx.sleepFor('1s');
    const result = await ctx.runChild<
      Total & { id: string },
      Record<string, Receipt>
    >('sample-receipt', { id, cents });
    return result['sample-receipt'];
  }
}

/** Reserve capacity for both the durable parent and regular child tasks. */
@Module({
  imports: [
    HatchetModule.forRoot({
      config,
      workers: [{ name: 'checkout-worker', slots: 3, durableSlots: 1 }],
    }),
  ],
  providers: [Checkout, Receipts],
})
export class OrdersModule {}
