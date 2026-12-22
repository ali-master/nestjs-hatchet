import { Logger } from '@nestjs/common';
import { OnHatchetEvent, type HatchetEvent } from './events.js';
type Sink = {
  info?: (fields: object) => unknown;
  log?: (fields: object) => unknown;
  error: (fields: object) => unknown;
};
/** Log bounded lifecycle fields. Never serialize the SDK error, inputs or metadata. */
export class HatchetLogger {
  constructor(private readonly sink: Sink = new Logger('Hatchet')) {}
  @OnHatchetEvent()
  record({
    kind,
    name,
    workflow,
    attempt,
    connection,
    runId,
    elapsedMs,
  }: HatchetEvent) {
    const fields = {
      kind,
      name,
      workflow,
      attempt,
      connection,
      runId,
      elapsedMs,
    };
    if (kind === 'task.failed' || kind === 'worker.error')
      return this.sink.error(fields);
    return (this.sink.info ?? this.sink.log)?.call(this.sink, fields);
  }
}
