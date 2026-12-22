import {
  HatchetTestingModule,
  HatchetMockClient,
} from '@usex/nestjs-hatchet/testing';
export const testing = HatchetTestingModule.forRoot({ mock: true });
export async function replay(client: HatchetMockClient) {
  client.mockTask(
    'charge',
    { ok: true },
    { failures: [Error('offline')], delayMs: 100, retries: 1 },
  );
  const result = client.run('charge', { id: '1' });
  client.clock.advance(100);
  return result;
}
