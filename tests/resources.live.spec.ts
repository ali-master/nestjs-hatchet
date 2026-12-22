import { randomUUID } from 'node:crypto';
import { APIContracts } from '@hatchet-dev/typescript-sdk/clients/rest';
import { Test, type TestingModule } from '@nestjs/testing';
import { HatchetModule, HatchetResources } from '../lib/index.js';
import { labs, live, local, liveOptions } from './support/live.js';

const session = local?.session;

describe.runIf(live)('dashboard resources', () => {
  let app: TestingModule;
  let resources: HatchetResources;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [HatchetModule.forRoot(liveOptions())],
    }).compile();
    await app.init();
    resources = app.get(HatchetResources);
  });
  afterAll(async () => app?.close());

  it('reads activity, queues and registered resources without a worker', async () => {
    const since = new Date(Date.now() - 3_600_000).toISOString();
    const snapshot = await resources.overview({ since });
    expect(snapshot.statuses.completed).toEqual(expect.any(Number));
    expect(snapshot.queues).toHaveProperty('queues');
    const pages = await Promise.all([
      resources.runs.list({ limit: 1 }),
      resources.activity.logs({ since, limit: 1 }),
      resources.activity.eventKeys(),
      resources.events.list({ limit: 1 }),
      resources.workers.list(),
      resources.workflows.list({ limit: 1 }),
      resources.schedules.list({ limit: 1 }),
      resources.crons.list({ limit: 1 }),
      resources.webhooks.list(),
      resources.filters.list(),
      resources.rateLimits.list({ limit: 1 }),
    ]);
    for (const page of pages) expect(Array.isArray(page.rows)).toBe(true);
    expect((await resources.tenants.current()).metadata.id).toBeTruthy();
    expect((await resources.settings.policy()).limits).toBeDefined();
  }, 30000);

  it.runIf(!!local)(
    'reads local tenant policies and provider lists',
    async () => {
      expect(await resources.settings.alerts()).toHaveProperty('metadata');
      expect(await resources.settings.entitlements()).toHaveProperty(
        'durableStreams',
      );
      expect((await resources.activity.topics()).rows).toBeDefined();
      expect((await resources.sandboxes.list()).rows).toBeDefined();
      expect((await resources.endpoints.list()).rows).toBeDefined();
    },
  );

  it.runIf(labs)(
    'seeds the full stack with tenant features and observability enabled',
    async () => {
      expect(await resources.settings.entitlements()).toMatchObject({
        auditLogs: true,
        prometheusMetrics: true,
        strictAdditionalMetadataFilters: true,
        durableStreams: true,
        serverlessOperator: true,
        sandboxOperator: true,
      });
      const meta = await fetch(
        `http://${local!.host}:${local!.apiPort}/api/v1/meta`,
      );
      expect(await meta.json()).toMatchObject({
        observabilityEnabled: true,
        prometheusServerEnabled: true,
      });
    },
  );

  it.runIf(labs)(
    'uses session authentication only for the two admin requests',
    async () => {
      const origin = `http://${local!.host}:${local!.apiPort}`;
      expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      const params = {
        headers: { Cookie: session, Origin: origin, Authorization: null },
        maxRedirects: 0,
      };
      const memberships = await resources.tenants.memberships(params);
      expect(memberships.rows?.length).toBeGreaterThan(0);
      expect(
        Array.isArray((await resources.settings.tokens(params)).rows),
      ).toBe(true);
    },
  );

  it.runIf(labs)(
    'manages a disabled sandbox provider without provisioning a workspace',
    async () => {
      const providers = resources.sandboxes;
      const provider = await providers.create({
        name: 'nest-' + randomUUID().slice(0, 8),
        kind: APIContracts.V1SandboxProviderKind.E2B,
        apiKey: randomUUID(),
        enabled: false,
      });
      const id = provider.metadata.id;
      try {
        expect(await providers.get(id)).toMatchObject({ enabled: false });
        expect(
          await providers.update(id, { labels: { suite: 'nest' } }),
        ).toMatchObject({ labels: { suite: 'nest' } });
        expect((await providers.events(id)).rows).toBeDefined();
      } finally {
        await providers.delete(id);
      }
    },
  );

  it.runIf(labs)(
    'creates a temporary rate limit and removes it by key',
    async () => {
      const key = 'nest-' + randomUUID();
      await resources.rateLimits.upsert({ key, limit: 2 });
      try {
        await vi.waitFor(
          async () => {
            const page = await resources.rateLimits.list({ search: key });
            expect(page.rows?.some((row) => row.key === key)).toBe(true);
          },
          { timeout: 5000 },
        );
      } finally {
        await resources.deleteRateLimit(key);
      }
    },
    15000,
  );

  it.runIf(labs)(
    'receives an authenticated webhook as a tenant event',
    async () => {
      const name = 'nest-' + randomUUID().slice(0, 8);
      const apiKey = randomUUID();
      await resources.webhooks.create({
        sourceName: APIContracts.V1WebhookSourceName.GENERIC,
        name,
        eventKeyExpression: `'${name}'`,
        auth: { headerName: 'X-API-Key', apiKey },
        returnEventAsResponsePayload: true,
      });
      try {
        const result = await resources.triggers.receiveWebhook(
          name,
          { value: 42 },
          { headers: { 'X-API-Key': apiKey } },
        );
        expect(result.event?.key).toBe(name);
        // The events API indexes the webhook asynchronously.
        await vi.waitFor(
          async () => {
            expect(
              (await resources.activity.event(result.event!.metadata.id)).key,
            ).toBe(name);
          },
          { timeout: 10000 },
        );
      } finally {
        await resources.webhooks.delete(name);
      }
    },
    15000,
  );
});
