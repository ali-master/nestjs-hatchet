import { randomUUID } from 'node:crypto';
import { signHex } from '@hatchet-dev/serverless';

export const endpointId: string = randomUUID();
export const secret: string = randomUUID();

/** Produce an operator request using the official signature helper. */
export async function signedRequest(
  url: string,
  {
    id = endpointId,
    key = secret,
    timestamp = Math.floor(Date.now() / 1000),
    action = 'math:first',
  } = {},
): Promise<Request> {
  const envelope = { endpointId: id, timestampUnixSeconds: timestamp };
  const [workflow, task] = action.split(':');
  const body = JSON.stringify(
    url.endsWith('/healthcheck')
      ? envelope
      : {
          ...envelope,
          version: 1,
          action: {
            tenantId: randomUUID(),
            workflowRunId: randomUUID(),
            jobId: randomUUID(),
            jobName: workflow,
            jobRunId: randomUUID(),
            taskId: randomUUID(),
            taskRunExternalId: randomUUID(),
            taskName: task,
            actionId: action,
            actionType: 0,
            priority: 1,
            actionPayload: JSON.stringify({
              input: { value: 3 },
              parents: {},
              triggered_by: 'manual',
            }),
          },
        },
    null,
    2,
  );
  return new Request(url, {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/json',
      'x-hatchet-endpoint-id': id,
      'x-hatchet-timestamp': String(timestamp),
      'x-hatchet-signature': await signHex(key, body),
    },
  });
}
