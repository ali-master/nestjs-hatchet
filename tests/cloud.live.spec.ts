import { Test } from '@nestjs/testing';
import {
  HatchetClient,
  HatchetEndpoints,
  HatchetModule,
} from '../lib/index.js';
import { liveOptions } from './support/live.js';

it.runIf(process.env.HATCHET_TEST_CLOUD === '1')(
  'verifies Cloud tenant access, feature availability and optional endpoint ownership',
  async () => {
    const app = await Test.createTestingModule({
      imports: [HatchetModule.forRoot(liveOptions())],
    }).compile();
    await app.init();
    try {
      const client = app.get(HatchetClient);
      const tenant = await client.tenant.get();
      expect(tenant.metadata.id).toBe(client.tenantId);
      const { data: features } = await client.api.tenantEntitlementsGet(
        client.tenantId,
      );
      expect(features).toHaveProperty('durableStreams');
      const id = process.env.HATCHET_CLOUD_ENDPOINT_ID;
      const invoke = process.env.HATCHET_CLOUD_INVOKE_TEST === '1';
      if (invoke && !id)
        throw new Error('Set HATCHET_CLOUD_ENDPOINT_ID for a deployed sample');
      if (id) {
        expect(features.serverlessOperator).toBe(true);
        const endpoints = app.get(HatchetEndpoints);
        const endpoint = await endpoints.get(id);
        expect(endpoint.tenantId).toBe(client.tenantId);
        if (invoke) {
          expect(endpoint.status.healthy).toBe(true);
          expect(endpoint.status.registeredActions).toContain(
            'nest-serverless-echo:nest-serverless-echo',
          );
          const result = await client.run('nest-serverless-echo', {
            message: 'cloud smoke',
          });
          expect(result).toMatchObject({
            'nest-serverless-echo': { message: 'cloud smoke' },
          });
        }
        await endpoints.events(id, { limit: 1 });
      }
    } finally {
      await app.close();
    }
  },
  60000,
);
