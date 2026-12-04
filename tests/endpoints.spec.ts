import { Test } from '@nestjs/testing';
import {
  HatchetClient,
  HatchetEndpoints,
  HatchetModule,
} from '../lib/index.js';

it('rejects invalid URLs and short secrets before contacting the tenant API', async () => {
  const api = {
    v1ServerlessEndpointCreate: vi.fn(),
    v1ServerlessEndpointUpdate: vi.fn(),
  };
  const app = await Test.createTestingModule({
    imports: [HatchetModule.forRoot()],
  })
    .overrideProvider(HatchetClient)
    .useValue({ api })
    .compile();
  const endpoints = app.get(HatchetEndpoints);
  const input = {
    name: 'jobs',
    signingSecret: 'a'.repeat(32),
    healthcheckUrl: 'https://example.test/healthcheck',
    triggerUrl: 'https://example.test/trigger',
  };
  try {
    for (const triggerUrl of [
      'incomplete',
      'http://example.test',
      'https://example.test:8443',
      'https://a:b@example.test',
      'https://example.test/#bad',
    ])
      await expect(endpoints.create({ ...input, triggerUrl })).rejects.toThrow(
        'HTTPS',
      );
    await expect(
      endpoints.update('endpoint', { signingSecret: 'too short' }),
    ).rejects.toThrow('32');
    expect(api.v1ServerlessEndpointCreate).not.toHaveBeenCalled();
    expect(api.v1ServerlessEndpointUpdate).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});
