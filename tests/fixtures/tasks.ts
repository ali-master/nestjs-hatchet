import {
  Injectable,
  Inject,
  Scope,
  UseGuards,
  UsePipes,
  type ExecutionContext,
} from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import {
  Workflow,
  Task,
  BatchTask,
  DurableTask,
  OnSuccess,
  OnFailure,
  StandaloneBatchTask,
  StandaloneDurableTask,
  StandaloneTask,
  type DurableContext,
} from '../../lib/index.js';

/** Expose a DI dependency whose effect is visible in the step output. */
@Injectable()
export class Formatter {
  /** Uppercase the value after the input pipe has trimmed it. */
  format(value: string) {
    return value.toUpperCase();
  }
}

/** Exercise dependency ordering, Nest enhancers and completion hooks in one DAG. */
@Workflow({
  name: 'orders',
  worker: 'primary',
  on: { event: 'order:created' },
  taskDefaults: { retries: 3 },
})
export class Orders {
  constructor(private readonly formatter: Formatter) {}

  /** Suspend after parsing to exercise the durable context. */
  @DurableTask({ parents: ['parse'] })
  async wait(_input: unknown, ctx: DurableContext<{}>) {
    await ctx.sleepFor('1s');
    return { done: true };
  }

  /** Validate and normalize the input before calling the injected formatter. */
  @Task({ name: 'parse', retries: 2, executionTimeout: '30s' })
  @UseGuards({
    canActivate: (ctx: ExecutionContext) =>
      ctx.getType<string>() === 'hatchet' && !!ctx.getArgByIndex(0).name,
  })
  @UsePipes({
    transform: (arg, metadata) =>
      metadata.type === 'body' ? { name: arg.name.trim() } : arg,
  })
  parseOrder(input: { name: string }) {
    return { value: this.formatter.format(input.name) };
  }

  /** Broadcast one notification result to every member of the batch. */
  @BatchTask({
    parents: ['wait'],
    batch: { maxSize: 5, broadcastOutput: true },
  })
  notify() {
    return { sent: true };
  }

  /** Identify the failure callback in the generated declaration. */
  @OnFailure()
  failed() {
    return { failed: true };
  }

  /** Identify the success callback in the generated declaration. */
  @OnSuccess()
  completed() {
    return { completed: true };
  }
}

/** Track calls per request to expose accidental reuse of scoped handlers. */
@Injectable({ scope: Scope.REQUEST })
export class Notifications {
  private calls = 0;
  constructor(
    @Inject(REQUEST)
    private readonly request: { input: unknown; context: unknown },
  ) {}

  /** Return the Nest request and the invocation count for this instance. */
  @StandaloneTask({
    name: 'send',
    worker: 'secondary',
    on: { cron: '0 * * * *' },
  })
  send() {
    return { ...this.request, calls: ++this.calls };
  }

  /** Exercise discovery of a standalone durable handler. */
  @StandaloneDurableTask({ name: 'retry-send', worker: 'secondary' })
  retry() {
    return { ok: true };
  }

  /** Echo the batch while preserving each task run ID. */
  @StandaloneBatchTask({
    name: 'multi-send',
    worker: 'secondary',
    batch: { maxSize: 3 },
  })
  batch(inputs: Record<string, unknown>) {
    return inputs;
  }
}
