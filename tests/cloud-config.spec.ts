import { cloudOptions } from './support/live.js';

afterEach(() => vi.unstubAllEnvs());

it('never falls back to default worker credentials for Cloud tests', () => {
  vi.stubEnv('HATCHET_CLOUD_TOKEN', '');
  vi.stubEnv('HATCHET_CLIENT_TOKEN', 'another-tenant');
  expect(() => cloudOptions()).toThrow('HATCHET_CLOUD_TOKEN');
});

it('prevents a local API override from receiving the Cloud token', () => {
  vi.stubEnv('HATCHET_CLOUD_TOKEN', 'test-only');
  vi.stubEnv('HATCHET_CLIENT_API_URL', 'http://localhost:8888');
  expect(() => cloudOptions()).toThrow('Unset HATCHET_CLIENT_HOST_PORT');
});
