import { Injectable, type MessageEvent } from '@nestjs/common';
import {
  HatchetClient,
  type StreamCallOptions,
} from '@hatchet-dev/typescript-sdk/v1';
import { Observable, map } from 'rxjs';

/** One SDK iterator per observer, cancelled on disconnect. */
function observe<T>(open: (signal: AbortSignal) => AsyncIterable<T>) {
  return new Observable<T>((sink) => {
    const abort = new AbortController();
    const iterator = open(abort.signal)[Symbol.asyncIterator]();
    void (async () => {
      while (!sink.closed) {
        const next = await iterator.next();
        if (next.done) {
          sink.complete();
          break;
        }
        sink.next(next.value);
      }
    })().catch((error) => sink.error(error));
    return () => {
      abort.abort();
      void iterator.return?.().catch(() => undefined);
    };
  });
}
/** Run output and resumable durable topic feeds for Nest transports. */
@Injectable()
export class HatchetStreams {
  constructor(private readonly client: HatchetClient) {}
  /** Observe transient output from ctx.putStream. */
  observe(runId: string) {
    return observe(() => this.client.runs.subscribeToStream(runId));
  }
  /** Resume after a durable event cursor. */
  topic(topic: string, options: StreamCallOptions = {}) {
    return observe((signal) =>
      this.client.streams.subscribe(topic, {
        ...options,
        signal: options.signal
          ? AbortSignal.any([options.signal, signal])
          : signal,
      }),
    );
  }
  /** Produce Nest SSE frames with resumable IDs for durable topics. */
  sse(topic: string, cursor?: string): Observable<MessageEvent> {
    return this.topic(topic, { cursor }).pipe(
      map((event) => ({
        id: event.cursor,
        data: new TextDecoder().decode(event.payload),
      })),
    );
  }
  /** Adapt workflow output to GraphQL subscription results. */
  async *subscription(runId: string, field = 'progress') {
    for await (const data of this.client.runs.subscribeToStream(runId))
      yield { [field]: data };
  }
}
