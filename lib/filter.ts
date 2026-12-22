import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  IdempotencyCollisionError,
  BulkTriggerIdempotencyCollisionError,
} from '@hatchet-dev/typescript-sdk/v1';
/** Wrap SDK failures at the producer boundary, preserving the cause internally. */
export class HatchetRequestError extends Error {
  constructor(readonly failure: unknown) {
    super('Hatchet request failed', { cause: failure });
  }
}
/** Translate SDK conflicts and upstream errors through either Nest HTTP adapter. */
@Catch(
  HatchetRequestError,
  IdempotencyCollisionError,
  BulkTriggerIdempotencyCollisionError,
)
export class HatchetExceptionFilter implements ExceptionFilter {
  constructor(private readonly host: HttpAdapterHost) {}
  catch(error: unknown, host: ArgumentsHost) {
    const cause = error instanceof HatchetRequestError ? error.failure : error;
    const conflict =
      cause instanceof IdempotencyCollisionError ||
      cause instanceof BulkTriggerIdempotencyCollisionError;
    const status = conflict ? 409 : 502;
    return this.host.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      {
        statusCode: status,
        message: conflict
          ? 'Duplicate workflow trigger'
          : 'Hatchet request failed',
      },
      status,
    );
  }
}
