# Workflow recipes

The fragments below use an injected `HatchetClient` named `client`, `HatchetRegistry` named `registry` and `HatchetResources` named `resources`. Declare decorated methods on providers registered in the worker module. See [the complete module](workflows.md) for imports.

## Retries and task limits

```ts
@StandaloneTask({
  name: 'price-quote',
  retries: 2,
  executionTimeout: '20s',
  on: { event: 'quote:requested' },
})
quote(input: { cents: number }, ctx: Context<{ cents: number }>) {
  return { cents: input.cents, attempt: ctx.retryCount() };
}
```

Publish `await client.events.push('quote:requested', { cents: 850 })` or submit the task by name. Give writes an idempotency key before enabling retries. `executionTimeout` bounds a running attempt. Use `scheduleTimeout` for time spent waiting to start. Set common step options once under `@Workflow({ name, taskDefaults: { retries: 2 } })`.

Use worker `slots` to cap local execution capacity. Use the SDK's `concurrency` settings to coordinate related runs across workers. The decorator options also accept applicable SDK settings for backoff, priority, worker labels, conditional execution and scheduling. Use the [option types](api.md#decorators-and-types) for the chosen task kind.

## Rate limits

Use a static key when many jobs consume the same external quota. Create the key before sending work. This example allows 30 units per minute in the configured tenant.

```ts
import { RateLimitDuration } from '@hatchet-dev/typescript-sdk/v1';

await resources.rateLimits.upsert({
  key: 'mail-api',
  limit: 30,
  duration: RateLimitDuration.MINUTE,
});
```

Reference the same key on a task. Each invocation requests one unit.

```ts
@StandaloneTask({
  name: 'send-receipt',
  rateLimits: [{ staticKey: 'mail-api', units: 1 }],
})
sendReceipt(input: { orderId: string }) {
  return this.mail.sendReceipt(input.orderId);
}
```

Here `mail` is your injected mail service. For a quota per customer, use a dynamic expression such as `{ dynamicKey: 'input.customerId', limit: 10, duration: RateLimitDuration.MINUTE, units: 1 }` and include `customerId` in the task input.

```ts
const limits = await resources.rateLimits.list({ search: 'mail-api' });
await resources.rateLimits.pause({
  key: 'mail-api',
  until: new Date(Date.now() + 60_000),
});
```

Pausing delays queued work that needs the key. Remove an unused key with `await resources.deleteRateLimit('mail-api')`. The [Labs test](../tests/resources.live.spec.ts) creates, finds and removes a unique key. It does not measure throughput under load.

## Durable work and child runs

Use `@DurableTask` inside a workflow or `@StandaloneDurableTask` for an independently callable entry point. Use context operations so the engine can checkpoint progress.

```ts
@DurableTask({ parents: ['validate', 'total'] })
async finalize(_input: Order, ctx: DurableContext<Order>) {
  const { id } = await ctx.parentOutput<{ id: string }>('validate');
  const { cents } = await ctx.parentOutput<{ cents: number }>('total');
  await ctx.sleepFor('1s');
  const outputs = await ctx.runChild<
    { id: string; cents: number },
    Record<string, { receipt: string }>
  >('sample-receipt', { id, cents });
  return outputs['sample-receipt'];
}
```

See the [orders module](../sample/src/advanced/orders.ts) for the `Order` type and both parents. The child needs an available worker. Keep external effects safe to repeat and use the SDK's durable event waits for external signals. Test suspension and recovery against an engine.

## Batching

Each input is keyed by task run ID. Keep those IDs when returning one result per input. The batch flushes according to its configured size and interval.

```ts
@StandaloneBatchTask({
  name: 'double',
  batch: { maxSize: 3, maxInterval: '1s' },
})
double(inputs: Record<string, { value: number }>) {
  return Object.fromEntries(
    Object.entries(inputs).map(([id, input]) => [id, { value: input.value * 2 }]),
  );
}
```

Use `@BatchTask` for a step in a graph. When every input should receive the same result, use the SDK's `broadcastOutput` option. Run [the batch sample](../sample/src/advanced/batch.ts) with `npm run sample:local -- batch`.

## Dynamic DAGs

Use a static `@Workflow` when the dependencies are known at registration time. To compose the graph at runtime, resolve previously registered standalone tasks with `getTask`. The following example assumes two tasks named `double` and `increment` that both accept and return `{ value: number }`.

```ts
type Value = { value: number };
const first = registry.getTask<Value, Value>('double');
const second = registry.getTask<Value, Value>('increment');
const dag = await client.dynamicDag<Value>({
  name: 'calculate',
  tasks: [{ task: first }, { task: second, parents: [first] }],
}).create();

const result = await dag.run({ value: 3 });
const doubled = dag.getTaskOutput(result, first);
const incremented = dag.getTaskOutput(result, second);
```

In the [working example](../tests/advanced.live.spec.ts), the outputs are 6 and 4. The parent relation sets execution order. Both handlers read the original value 3. Read the parent's output explicitly when you need its value. This feature requires engine support.

## Pause a workflow

Use the tenant workflow client to manage a deployed definition. Pass a workflow ID or declaration accepted by the SDK. Review the queue retention period before pausing. Work held beyond that period can be dropped.

```ts
const workflow = registry.getWorkflow('greeting');
await resources.workflows.pause(workflow, { queueTTL: '10m' });
// Resume when the downstream service is ready.
await resources.workflows.unpause(workflow);
```

For one worker, use [worker pause controls](workers.md#start-manually). For an API quota, [pause the rate limit key](#rate-limits).

## Streams

Use a topic for durable messages and a run reference for one execution's progress. The following fragment publishes a message and reads one event on a fresh topic.

```ts
const topic = 'demo-' + crypto.randomUUID();
await resources.streams.publish(topic, 'ready');
const events = resources.streams.events(topic, { signal: AbortSignal.timeout(10_000) });
for await (const event of events) {
  console.log(new TextDecoder().decode(event.payload), event.cursor);
  break;
}
```

Inspect `topicMetadata(topic)` for the latest cursor and message count. The [integration test](../tests/streams.live.spec.ts) resets its own temporary topic in a `finally` block. Avoid resetting shared topics. For activity tied to a single task or workflow, see [logs and run events](resources.md#activity-and-observability).
