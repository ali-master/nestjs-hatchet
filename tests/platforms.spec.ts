import { cloudflare } from '@hatchet-dev/serverless/cloudflare';
import { vercel } from '@hatchet-dev/serverless/vercel';
import { classifyResponse } from '@hatchet-dev/serverless/testing';
import { HatchetServerless } from '../lib/serverless/index.js';
import { endpointModule } from './fixtures/serverless.js';
import { endpointId, secret, signedRequest } from './support/signed-request.js';

it('serves the same Nest declaration through Vercel and Cloudflare adapter functions', async () => {
  const app = await endpointModule();
  await app.init();
  try {
    const workflows = app.get(HatchetServerless).select(['math']);
    const routes = vercel({ workflows, secret, endpointId, durable: false });
    const result = await routes.POST(
      await signedRequest('https://example.test/api/hatchet/trigger'),
      { params: Promise.resolve({}) },
    );
    expect(await classifyResponse(result)).toMatchObject({
      status: 'completed',
      output: { value: 6 },
    });
    const worker = cloudflare({ workflows });
    const response = await worker.fetch(
      await signedRequest('https://example.test/hatchet/trigger'),
      { HATCHET_SIGNING_SECRET: secret, HATCHET_ENDPOINT_ID: endpointId },
      {},
    );
    expect(await classifyResponse(response)).toMatchObject({
      status: 'completed',
      output: { value: 6 },
    });
  } finally {
    await app.close();
  }
});
