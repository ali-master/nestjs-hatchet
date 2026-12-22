import { UseInterceptors } from '@nestjs/common';
import {
  StandaloneTask,
  HatchetTraceInterceptor,
  traceMetadata,
  HatchetClient,
} from '@usex/nestjs-hatchet';
export class Trace {
  @UseInterceptors(HatchetTraceInterceptor)
  @StandaloneTask({ name: 'send' })
  send() {
    return { ok: true };
  }
}
export function submit(client: HatchetClient) {
  return client.runNoWait('send', {}, { additionalMetadata: traceMetadata() });
}
