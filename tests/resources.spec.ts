import { Test } from '@nestjs/testing';
import {
  HatchetClient,
  HatchetEndpoints,
  HatchetModule,
  HatchetResources,
} from '../lib/index.js';

/** Resolve the same provider graph as a producer without opening an SDK connection. */
async function setup(client: object) {
  const app = await Test.createTestingModule({
    imports: [HatchetModule.forRoot()],
  })
    .overrideProvider(HatchetClient)
    .useValue(client)
    .compile();
  return { app, resources: app.get(HatchetResources) };
}

it('shares SDK resource instances and the validated endpoint manager', async () => {
  const client = {
    runs: {},
    events: {},
    logs: {},
    streams: {},
    schedules: {},
    crons: {},
    webhooks: {},
    workers: {},
    workflows: {},
    ratelimits: {},
    filters: {},
    metrics: {},
  };
  const { app, resources } = await setup(client);
  try {
    expect(resources.endpoints).toBe(app.get(HatchetEndpoints));
    expect(resources.rateLimits).toBe(client.ratelimits);
    for (const key of [
      'runs',
      'events',
      'logs',
      'streams',
      'schedules',
      'crons',
      'webhooks',
      'workers',
      'workflows',
      'filters',
      'metrics',
    ] as const) {
      expect(resources[key]).toBe(client[key]);
    }
  } finally {
    await app.close();
  }
});

it('binds only tenant routes, forwards request options and returns the payload', async () => {
  const api = {
    tenantUpdate: vi.fn().mockResolvedValue({ data: { name: 'Test' } }),
    v1SandboxProviderGet: vi
      .fn()
      .mockResolvedValue({ data: { enabled: false } }),
    workflowCronUpdate: vi.fn().mockResolvedValue({ data: undefined }),
    rateLimitDelete: vi.fn().mockResolvedValue({ data: undefined }),
  };
  const { app, resources } = await setup({ tenantId: 'tenant', api });
  try {
    const params = { signal: new AbortController().signal };
    expect(await resources.tenants.update({ name: 'Test' }, params)).toEqual({
      name: 'Test',
    });
    expect(api.tenantUpdate).toHaveBeenCalledWith(
      'tenant',
      { name: 'Test' },
      params,
    );
    expect(await resources.sandboxes.get('provider')).toEqual({
      enabled: false,
    });
    expect(api.v1SandboxProviderGet).toHaveBeenCalledWith('provider');
    await resources.triggers.updateCron('job', { enabled: false });
    expect(api.workflowCronUpdate).toHaveBeenCalledWith('tenant', 'job', {
      enabled: false,
    });
    await resources.deleteRateLimit('limit');
    expect(api.rateLimitDelete).toHaveBeenCalledWith('tenant', {
      key: 'limit',
    });
  } finally {
    await app.close();
  }
});

it('propagates rejected operations without retrying as an administrator', async () => {
  const denied = new Error('Forbidden');
  const api = { apiTokenList: vi.fn().mockRejectedValue(denied) };
  const metrics = {
    getTaskStatusMetrics: vi.fn().mockResolvedValue({ completed: 1 }),
    getQueueMetrics: vi.fn().mockRejectedValue(denied),
  };
  const { app, resources } = await setup({ tenantId: 'tenant', api, metrics });
  try {
    await expect(resources.settings.tokens()).rejects.toBe(denied);
    expect(api.apiTokenList).toHaveBeenCalledExactlyOnceWith('tenant');
    const query = { since: new Date(0).toISOString() };
    await expect(resources.overview(query)).rejects.toBe(denied);
    expect(metrics.getTaskStatusMetrics).toHaveBeenCalledWith(query);
  } finally {
    await app.close();
  }
});
