import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { HatchetClient, HatchetModule } from '../lib/index.js';
import { cloud, labs, liveOptions } from './support/live.js';

it.runIf(labs || (cloud && process.env.HATCHET_STREAMS_TEST === '1'))(
  'publishes a durable stream event, reads it back and resets its topic',
  async () => {
    const app = await Test.createTestingModule({
      imports: [HatchetModule.forRoot(liveOptions())],
    }).compile();
    await app.init();
    const client = app.get(HatchetClient);
    const topic = 'nestjs-' + randomUUID();
    try {
      await client.streams.publish(topic, 'hello');
      try {
        const meta = await client.streams.topicMetadata(topic);
        expect(meta.messageCount).toBe(1);
        const stream = client.streams.events(topic, {
          signal: AbortSignal.timeout(10000),
        });
        for await (const event of stream) {
          expect(new TextDecoder().decode(event.payload)).toBe('hello');
          expect(event.cursor).toBe(meta.latestCursor);
          return;
        }
        throw new Error('No stream event received');
      } finally {
        await client.streams.reset(topic);
      }
    } finally {
      await app.close();
    }
  },
  30000,
);
