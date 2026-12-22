import { Controller, Headers, Sse } from '@nestjs/common';
import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
} from '@nestjs/websockets';
import { map } from 'rxjs';
import { HatchetStreams } from '@usex/nestjs-hatchet';
/** Use behind an authenticated gateway with a tenant-specific topic. */
@Controller()
export class Progress {
  constructor(private readonly streams: HatchetStreams) {}
  @Sse('progress') events(@Headers('last-event-id') cursor?: string) {
    return this.streams.sse('progress', cursor);
  }
}
@WebSocketGateway()
export class Updates {
  constructor(private readonly streams: HatchetStreams) {}
  @SubscribeMessage('progress') updates(@MessageBody() runId: string) {
    return this.streams
      .observe(runId)
      .pipe(map((data) => ({ event: 'progress', data })));
  }
}
