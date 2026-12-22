import { Injectable } from '@nestjs/common';
import {
  hatchetContextInterceptor,
  HatchetExecutionContext,
  StandaloneTask,
} from '@usex/nestjs-hatchet';
export const tracing = hatchetContextInterceptor((host) => ({
  requestId: host.switchToHttp().getRequest().id,
}));
/** Read the metadata restored by the worker. */
@Injectable()
export class Tasks {
  constructor(private readonly context: HatchetExecutionContext) {}
  @StandaloneTask({ name: 'trace' }) trace() {
    return { id: this.context.requestId, run: this.context.runId };
  }
}
