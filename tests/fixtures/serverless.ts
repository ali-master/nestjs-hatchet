import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  StandaloneTask,
  StandaloneDurableTask,
  StandaloneBatchTask,
  type DurableContext,
  type Context,
  Workflow,
  Task,
} from '../../lib/index.js';
import { HatchetServerlessModule } from '../../lib/serverless/index.js';

/** Exercise injection through the same provider in every adapter. */
@Injectable()
class Maths {
  /** Return an object so the SDK preserves the output shape. */
  double(value: number) {
    return { value: value * 2 };
  }
}

/** Provide ordinary, dependent and durable actions on a tokenless endpoint. */
@Workflow({ name: 'math' })
class Calculator {
  constructor(private readonly maths: Maths) {}

  /** Compute the parent result from a signed input. */
  @Task({ hatchetClient: false })
  first({ value }: { value: number }) {
    return this.maths.double(value);
  }

  /** Resolve the supplied parent output from the SDK context. */
  @Task({ parents: ['first'] })
  async second(_input: unknown, ctx: Context<{}>) {
    return this.maths.double(
      (await ctx.parentOutput<{ value: number }>('first')).value,
    );
  }

  /** Remain unreachable when a deployment only selects the DAG. */
  @StandaloneTask({ name: 'internal' })
  internal() {
    return { internal: true };
  }

  /** Test socket-based delivery with the operator's virtual clock. */
  @StandaloneDurableTask({ name: 'delayed' })
  async delayed(
    { value }: { value: number },
    ctx: DurableContext<{ value: number }>,
  ) {
    await ctx.sleepFor('3s');
    return this.maths.double(value);
  }

  /** Guard against silent batch-to-singleton conversion. */
  @StandaloneBatchTask({ name: 'unsupported', batch: { maxSize: 2 } })
  batch() {
    return {};
  }
}

/** Build a Nest context without a Hatchet token or network connection. */
export function endpointModule() {
  return Test.createTestingModule({
    imports: [HatchetServerlessModule],
    providers: [Maths, Calculator],
  })
    .setLogger({ log() {}, warn() {}, error() {} })
    .compile();
}
