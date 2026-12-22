---
name: nestjs-hatchet-workflows
description: "Implement NestJS tasks and workflows with @usex/nestjs-hatchet. Use for dependency graphs, durable waits, managed workers, event and cron triggers, retries, rate limits, concurrency or idempotency."
---

# Build Hatchet workflows in NestJS

Inspect existing worker registrations, trigger names, input types and failure handling before changing a workflow. The examples use the public 0.3.0 API. Keep published names stable for producers, schedules and in-flight work.

## Pick the declaration

- Use `@StandaloneTask({ name })` for one independently submitted operation. Inject application services through the provider constructor.
- Use `@Workflow({ name })` and `@Task` for a dependency graph. A child receives the original input. Declare its parents explicitly and read their results from the SDK context.
- Use `@DurableTask` or `@StandaloneDurableTask` with `DurableContext` for durable waits or orchestration. Use SDK wait primitives so a suspended run can resume. Allocate durable slots and leave regular slots for children.
- Use a batch declaration when runs share a bulk operation. Preserve the input task-run IDs as keys in the output map.

```ts
import {
  Task, Workflow, Retry, Timeout, type Context,
} from '@usex/nestjs-hatchet';

type Order = { orderId: string; subtotalCents: number };

@Workflow({ name: 'price-order' })
export class PriceOrder {
  @Task()
  validate(input: Order) {
    if (!Number.isSafeInteger(input.subtotalCents) || input.subtotalCents < 0) {
      throw new Error('Invalid subtotal');
    }
    return { cents: input.subtotalCents };
  }

  @Retry(2)
  @Timeout('20s', '2m')
  @Task({ parents: ['validate'] })
  async quote(input: Order, ctx: Context<Order>) {
    const { cents } = await ctx.parentOutput<{ cents: number }>('validate');
    return { orderId: input.orderId, cents };
  }
}
```

Register `PriceOrder` in `providers`. Configure `workers: [{ name: 'billing', slots: 4 }]` in the owning Hatchet root. With several workers, select one via `@Worker('billing')` or the declaration's `worker` setting. Avoid registering the same name through a second declaration.

## Match the policy to the failure

- For transient failures use `@Retry` with bounded backoff. The first `@Timeout` argument limits execution, the second limits time waiting to start. Apply these to the method that does the work.
- For an external API quota use `@RateLimit({ key: 'mail', limit: 30, duration: 'MINUTE' })`. Managed workers upsert static quotas on startup. Coordinate shared keys and confirm the worker can write quotas. Use a CEL `dynamicKey` for per-input quotas.
- For simultaneous work per customer use `@Concurrency({ expression: 'input.customerId', maxRuns: 1 })` with a validated customer key. For duplicate submissions apply `@Idempotent` on a workflow class or standalone method. Protect side effects separately against retries.
- For scheduled or event-driven entry points use `@Cron('0 8 * * *', { timezone: 'Asia/Tehran' })`, `@Every('30m')` or `@OnEvent` on a standalone method. Use one native `on` definition for mixed triggers. Keep cron expressions at five fields. Avoid duplicating a registered schedule with a local timer.

Check the graph for missing parents, cycles and worker assignment. Test both a valid input and a failing dependency. Confirm retries and quota enforcement with a disposable engine when those behaviors matter.

[Workflow guide](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/docs/workflows.md) · [Policy examples](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/docs/features.md#retry)
