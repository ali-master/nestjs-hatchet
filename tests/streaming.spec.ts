import { firstValueFrom } from 'rxjs';
import { HatchetStreams, type HatchetClient } from '../lib/index.js';
it('maps SSE cursors, releases streams and formats graphql responses', async () => {
  let signal: AbortSignal | undefined;
  const streams = new HatchetStreams({
    runs: {
      async *subscribeToStream() {
        yield 'hello';
      },
    },
    streams: {
      async *subscribe(
        topic: string,
        opts: { signal: AbortSignal; cursor: string },
      ) {
        signal = opts.signal;
        expect(opts.cursor).toBe('before');
        yield { cursor: 'after', payload: new TextEncoder().encode(topic) };
      },
    },
  } as unknown as HatchetClient);
  expect(await firstValueFrom(streams.sse('mail', 'before'))).toEqual({
    id: 'after',
    data: 'mail',
  });
  expect(signal?.aborted).toBe(true);
  expect(await firstValueFrom(streams.observe('run'))).toBe('hello');
  expect((await streams.subscription('run').next()).value).toEqual({
    progress: 'hello',
  });
});
