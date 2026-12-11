import { liveOptions } from './support/live.js';

afterEach(() => vi.unstubAllEnvs());

it('never falls back to default worker credentials for Cloud tests', () => {
  vi.stubEnv('HATCHET_TEST_CLOUD', '1');
  vi.stubEnv('HATCHET_CLOUD_TOKEN', '');
  vi.stubEnv('HATCHET_CLIENT_TOKEN', 'another-tenant');
  expect(() => liveOptions()).toThrow('HATCHET_CLOUD_TOKEN');
});

it('prevents a local API override from receiving the Cloud token', () => {
  vi.stubEnv('HATCHET_TEST_CLOUD', '1');
  vi.stubEnv('HATCHET_CLOUD_TOKEN', 'test-only');
  vi.stubEnv('HATCHET_CLIENT_API_URL', 'http://localhost:8888');
  expect(() => liveOptions()).toThrow('Unset HATCHET_CLIENT_HOST_PORT');
});
