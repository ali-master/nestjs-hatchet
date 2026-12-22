import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { HatchetEndpoints, HatchetModule } from '../lib/index.js';
import { cloud, labs, liveOptions } from './support/live.js';

it.runIf(labs || (cloud && process.env.HATCHET_ENDPOINTS_TEST === '1'))(
  'manages a disabled registration without contacting a deployment',
  async () => {
    const app = await Test.createTestingModule({
      imports: [HatchetModule.forRoot(liveOptions())],
    }).compile();
    await app.init();
    const endpoints = app.get(HatchetEndpoints);
    const name = 'nest-' + randomUUID().slice(0, 8);
    try {
      const registration = await endpoints.create({
        name,
        enabled: false,
        signingSecret: randomUUID(),
        healthcheckUrl: 'https://example.com/hatchet/healthcheck',
        triggerUrl: 'https://example.com/hatchet/trigger',
      });
      const id = registration.metadata.id;
      try {
        expect(registration).not.toHaveProperty('signingSecret');
        expect(await endpoints.get(id)).toMatchObject({ name, enabled: false });
        expect(
          await endpoints.update(id, { name: name + '-renamed' }),
        ).toMatchObject({ name: name + '-renamed' });
        expect((await endpoints.list({ limit: 1 })).rows?.length).toBe(1);
        expect(
          Array.isArray((await endpoints.events(id, { limit: 5 })).rows),
        ).toBe(true);
      } finally {
        await endpoints.delete(id);
      }
    } finally {
      await app.close();
    }
  },
  30000,
);
