import {
  Injectable,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common';
import {
  context,
  trace,
  propagation,
  SpanKind,
  SpanStatusCode,
} from '@opentelemetry/api';
import { Observable, defer, finalize, tap } from 'rxjs';
import { HatchetExecutionContext } from './context/execution.js';
/** Capture W3C trace context without forwarding arbitrary baggage. */
export function traceMetadata() {
  const carrier: Record<string, string> = {};
  propagation.inject(context.active(), carrier);
  const result: Record<string, string> = {};
  for (const key of ['traceparent', 'tracestate'])
    if (carrier[key]) result[key] = carrier[key];
  return result;
}
/** Link the producer span to one Nest worker attempt, using the app's tracer provider. */
@Injectable()
export class HatchetTraceInterceptor implements NestInterceptor {
  constructor(private readonly execution: HatchetExecutionContext) {}
  intercept(host: ExecutionContext, next: CallHandler) {
    return new Observable((subscriber) => {
      const { traceparent, tracestate } = this.execution.metadata;
      const parent = propagation.extract(context.active(), {
        traceparent,
        tracestate,
      });
      const span = trace
        .getTracer('@usex/nestjs-hatchet')
        .startSpan(
          'hatchet.' + host.getHandler().name,
          { kind: SpanKind.CONSUMER },
          parent,
        );
      return context.with(trace.setSpan(parent, span), () =>
        defer(() => next.handle())
          .pipe(
            tap({
              error: () => span.setStatus({ code: SpanStatusCode.ERROR }),
            }),
            finalize(() => span.end()),
          )
          .subscribe(subscriber),
      );
    });
  }
}
