import { trace, propagation } from '@opentelemetry/api';
import { firstValueFrom, of } from 'rxjs';
import {
  HatchetTraceInterceptor,
  HatchetExecutionContext,
  traceMetadata,
} from '../lib/index.js';
it('forwards only trace headers and finishes the span', async () => {
  const end = vi.fn();
  try {
    vi.spyOn(propagation, 'inject').mockImplementation((_, c) => {
      Object.assign(c as object, { traceparent: 'test', baggage: 'private' });
    });
    expect(traceMetadata()).toEqual({ traceparent: 'test' });
    vi.spyOn(trace, 'getTracer').mockReturnValue({
      startSpan: () => ({ end }),
    } as never);
    const span = new HatchetTraceInterceptor(new HatchetExecutionContext());
    await firstValueFrom(
      span.intercept({ getHandler: () => function work() {} } as never, {
        handle: () => of(1),
      }),
    );
    expect(end).toHaveBeenCalledOnce();
  } finally {
    vi.restoreAllMocks();
  }
});
