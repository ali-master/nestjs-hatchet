import { AsyncLocalStorage } from 'node:async_hooks';
import {
  Injectable,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import type { Context, RunOpts } from '@hatchet-dev/typescript-sdk/v1';
const keys = [
  'tenantId',
  'requestId',
  'correlationId',
  'traceId',
  'traceparent',
  'tracestate',
  'userId',
  'locale',
] as const;
type Metadata = Record<string, string>;
const scope = new AsyncLocalStorage<{ metadata: Metadata; runId?: string }>();
/** Keep an explicit allowlist across transport boundaries. */
@Injectable()
export class HatchetExecutionContext {
  get metadata(): Readonly<Metadata> {
    return scope.getStore()?.metadata ?? {};
  }
  get runId() {
    return scope.getStore()?.runId;
  }
  get tenantId() {
    return this.metadata.tenantId;
  }
  get requestId() {
    return this.metadata.requestId;
  }
  get correlationId() {
    return this.metadata.correlationId;
  }
  get traceId() {
    return this.metadata.traceId;
  }
  get userId() {
    return this.metadata.userId;
  }
  get locale() {
    return this.metadata.locale;
  }
  /** Enter a scope from trusted application data. */
  run<T>(metadata: Metadata, callback: () => T, runId?: string) {
    return scope.run(
      { metadata: Object.freeze({ ...metadata }), runId },
      callback,
    );
  }
  /** Bind the current SDK attempt. */
  task<T>(ctx: unknown, callback: () => T) {
    const attempt = ctx as Partial<Context<any>> | undefined;
    return this.run(
      typeof attempt?.additionalMetadata === 'function'
        ? attempt.additionalMetadata()
        : {},
      callback,
      typeof attempt?.workflowRunId === 'function'
        ? attempt.workflowRunId()
        : undefined,
    );
  }
  /** Merge allowed keys into native run options. Explicit values win. */
  options(
    opts?: RunOpts,
    allow: readonly string[] = keys,
  ): RunOpts | undefined {
    const inherited = Object.fromEntries(
      Object.entries(this.metadata).filter(
        ([k, v]) => allow.includes(k) && typeof v === 'string',
      ),
    );
    return Object.keys(inherited).length
      ? {
          ...opts,
          additionalMetadata: { ...inherited, ...opts?.additionalMetadata },
        }
      : opts;
  }
}
/** Propagate trusted transport metadata for the lifetime of an RxJS subscription. */
export function hatchetContextInterceptor(
  select: (context: ExecutionContext) => Metadata,
): NestInterceptor {
  const context = new HatchetExecutionContext();
  return {
    intercept(host: ExecutionContext, next: CallHandler) {
      return new Observable((subscriber) =>
        context.run(select(host), () => next.handle().subscribe(subscriber)),
      );
    },
  };
}
