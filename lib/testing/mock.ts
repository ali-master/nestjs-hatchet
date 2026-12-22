import { Module, type DynamicModule } from '@nestjs/common';
import { HatchetClient, type RunOpts } from '@hatchet-dev/typescript-sdk/v1';
import { declarations } from '@hatchet-dev/typescript-sdk/edge';
import { HatchetModule } from '../hatchet.module.js';
import type { Reference } from '../references.js';

/** Manually advance delays used by the mock client without changing process timers. */
export class HatchetFakeClock {
  now = 0;
  private timers = new Map<() => void, number>();
  sleep(ms: number) {
    return new Promise<void>((resolve) =>
      this.timers.set(resolve, this.now + ms),
    );
  }
  advance(ms: number) {
    if (!Number.isFinite(ms) || ms < 0)
      throw new Error('Invalid clock advance');
    this.now += ms;
    for (const [resolve, at] of this.timers)
      if (at <= this.now) {
        this.timers.delete(resolve);
        resolve();
      }
  }
}
type Mock = {
  value: unknown;
  failures: Error[];
  retries: number;
  delay: number;
};
type Call = {
  name: string;
  input: unknown;
  options?: RunOpts;
  attempt: number;
  id: string;
};
/** Offline producer double. Real decorated handlers remain available through runTask. */
export class HatchetMockClient {
  readonly history: Call[] = [];
  readonly clock = new HatchetFakeClock();
  private readonly mocks = new Map<string, Mock>();
  private sequence = 0;
  constructor() {
    Object.assign(this, declarations());
  }
  /** Queue deterministic failures before a static or computed result. */
  mockWorkflow(
    name: string,
    value: unknown,
    options: { failures?: Error[]; retries?: number; delayMs?: number } = {},
  ) {
    const { failures = [], retries = 0, delayMs = 0 } = options;
    if (
      !Number.isSafeInteger(retries) ||
      retries < 0 ||
      !Number.isFinite(delayMs) ||
      delayMs < 0
    )
      throw Error('Invalid retry settings');
    this.mocks.set(name, {
      value,
      failures: [...failures],
      retries,
      delay: delayMs,
    });
    return this;
  }
  mockTask(
    name: string,
    value: unknown,
    options?: Parameters<HatchetMockClient['mockWorkflow']>[2],
  ) {
    return this.mockWorkflow(name, value, options);
  }
  async run(
    name: string | { name: string },
    input: unknown,
    options?: RunOpts,
  ) {
    return (await this.runNoWait(name, input, options)).result();
  }
  async runNoWait(
    workflow: string | { name: string },
    input: unknown,
    options?: RunOpts,
  ) {
    const name = typeof workflow === 'string' ? workflow : workflow.name;
    const mock = this.mocks.get(name);
    if (!mock) throw new Error('No mock for ' + name);
    const id = 'mock-' + ++this.sequence;
    const result = this.execute(mock, { name, input, options, attempt: 0, id });
    void result.catch(() => undefined);
    return { getWorkflowRunId: () => id, output: result, result: () => result };
  }
  private async execute(mock: Mock, call: Call) {
    for (let attempt = 0; ; attempt++) {
      this.history.push({ ...call, attempt });
      try {
        const failure = mock.failures.shift();
        if (failure) throw failure;
        return typeof mock.value === 'function'
          ? await mock.value(call.input, attempt)
          : mock.value;
      } catch (error) {
        if (attempt >= mock.retries) throw error;
        if (mock.delay) await this.clock.sleep(mock.delay);
      }
    }
  }
}
/** Provide a fresh mock and the production discovery path without network calls. */
@Module({})
export class HatchetTestingModule {
  static forRoot({
    refs,
  }: { mock?: true; refs?: Reference[] } = {}): DynamicModule {
    const client = new HatchetMockClient();
    return {
      module: HatchetTestingModule,
      imports: [
        HatchetModule.forRoot({
          client: client as unknown as HatchetClient,
          refs,
          autoStart: false,
        }),
      ],
      providers: [{ provide: HatchetMockClient, useValue: client }],
      exports: [HatchetModule, HatchetMockClient],
    };
  }
}
/** Register with Jest or Vitest expect.extend. */
export const hatchetMatchers = {
  toHaveTriggeredWorkflow(received: HatchetMockClient, name: string) {
    const pass = received.history.some((call) => call.name === name);
    return {
      pass,
      message: () =>
        `Expected ${name} ${pass ? 'not ' : ''}to have been triggered`,
    };
  },
};
