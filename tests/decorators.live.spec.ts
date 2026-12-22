import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  Cron,
  HatchetExecutionContext,
  HatchetModule,
  InjectTask,
  OnTaskCompleted,
  RateLimit,
  Retry,
  StandaloneTask,
  type TaskRef,
} from '../lib/index.js';
import { labs, liveOptions } from './support/live.js';

it.runIf(labs)(
  'propagates typed runs through a real worker with a server quota and timezone schedule',
  async () => {
    const name = 'checkout-' + randomUUID().slice(0, 8);

    @Injectable()
    class Jobs {
      constructor(readonly scope: HatchetExecutionContext) {}

      @RateLimit({ key: name, limit: 10, duration: 'MINUTE' })
      @Retry(1)
      @StandaloneTask({ name })
      checkout(input: { order: string }) {
        return { order: input.order, requestId: this.scope.requestId };
      }

      @Cron('0 8 * * *', { timezone: 'Asia/Tehran' })
      @StandaloneTask({ name: name + '-report' })
      report() {
        return { ok: true };
      }
    }

    class Api {
      constructor(
        @InjectTask(Jobs.prototype.checkout)
        readonly checkout: TaskRef<Jobs['checkout']>,
      ) {}

      completed: string[] = [];

      @OnTaskCompleted() done({ name }: { name: string }) {
        this.completed.push(name);
      }
    }

    const app = await Test.createTestingModule({
      imports: [
        HatchetModule.forRoot({
          ...liveOptions(),
          refs: [Jobs.prototype.checkout],
          workers: [{ name }],
        }),
      ],
      providers: [Jobs, Api],
    }).compile();
    try {
      await app.init();
      const api = app.get(Api);
      const pending = await app
        .get(HatchetExecutionContext)
        .run({ requestId: 'A' }, () => api.checkout.runNoWait({ order: '1' }));
      expect(await pending.output).toEqual({ order: '1', requestId: 'A' });
      expect(await api.checkout.run({ order: '2' })).toEqual({ order: '2' });
      expect(api.completed).toContain(name);
    } finally {
      await app.close();
    }
  },
  60000,
);
