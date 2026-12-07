import {
  classifyResponse,
  createTestOperator,
} from '@hatchet-dev/serverless/testing';
import { HatchetServerless } from '../lib/serverless/index.js';
import { endpointModule } from './fixtures/serverless.js';
import { endpointId, secret, signedRequest } from './support/signed-request.js';

const url = 'https://example.test/hatchet';
let app: Awaited<ReturnType<typeof endpointModule>>;
let endpoint: HatchetServerless;

beforeAll(async () => {
  app = await endpointModule();
  await app.init();
  endpoint = app.get(HatchetServerless);
});
afterAll(async () => {
  await app.close();
});

it('rejects empty, ambiguous, missing and batch selections', () => {
  for (const names of [[], ['math', 'math'], ['missing'], ['unsupported']])
    expect(() => endpoint.select(names)).toThrow();
});

it('advertises only the selected declaration and runs its injected handlers', async () => {
  const op = createTestOperator({
    secret,
    workflows: endpoint.select(['math']),
  });
  expect((await op.healthcheck()).workflows.map((w) => w.name)).toEqual([
    'math',
  ]);
  expect(await op.invoke('math:first', { value: 4 })).toEqual({ value: 8 });
  expect(
    await op.invoke('math:second', {}, { parents: { first: { value: 8 } } }),
  ).toEqual({ value: 16 });
  expect((await op.deliver('internal:internal', {})).httpStatus).toBe(404);
});

it('executes a durable sleep over the official in-memory socket pair', async () => {
  const op = createTestOperator({
    secret,
    workflows: endpoint.select(['delayed']),
    durable: true,
  });
  const first = await op.invokeDurable(
    'delayed:delayed',
    { value: 5 },
    { inlineWaitBudgetMs: 100 },
  );
  expect(first.status).toBe('evicted');
  op.clock.advance('4s');
  const result = await op.resume(first);
  expect(result).toMatchObject({
    status: 'completed',
    output: { value: 10 },
    httpStatus: 101,
  });
});

it('verifies signed fetch requests, endpoint identity, freshness and body limits', async () => {
  const options = {
    secret,
    endpointId,
    workflows: ['math'],
    runtime: { name: 'node' },
  };
  const handler = endpoint.handler(options);
  const post = async (opts = {}) =>
    handler.fetch(await signedRequest(url + '/trigger', opts));
  expect(await classifyResponse(await post())).toMatchObject({
    status: 'completed',
    output: { value: 6 },
  });
  expect((await post({ key: 'wrong' })).status).toBe(401);
  expect((await post({ id: 'another' })).status).toBe(403);
  expect((await post({ timestamp: 1 })).status).toBe(401);
  const tiny = endpoint.handler({ ...options, maxBodyBytes: 8 });
  expect((await tiny.fetch(await signedRequest(url + '/trigger'))).status).toBe(
    413,
  );
});
