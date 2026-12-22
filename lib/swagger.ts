import { applyDecorators, type Type } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse } from '@nestjs/swagger';
/** Describe an asynchronous producer route without exposing the SDK client. */
export function ApiHatchetRun(workflow: string, input: Type) {
  return applyDecorators(
    ApiOperation({ summary: 'Start ' + workflow }),
    ApiBody({ type: input }),
    ApiResponse({
      status: 202,
      description: 'Accepted by Hatchet',
      schema: {
        type: 'object',
        required: ['runId'],
        properties: { runId: { type: 'string' } },
      },
    }),
    ApiResponse({ status: 409, description: 'Duplicate workflow trigger' }),
    ApiResponse({ status: 502, description: 'Hatchet request failed' }),
  );
}
