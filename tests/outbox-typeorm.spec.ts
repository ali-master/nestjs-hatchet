import { typeormAdapter } from '../lib/outbox/index.js';
it('binds TypeORM positional parameters without interpolation', async () => {
  const query = vi.fn().mockResolvedValue([{ id: 1 }]);
  const adapter = typeormAdapter({ query: query });
  expect(await adapter('select $2, $1, $2', [1, 2])).toEqual([{ id: 1 }]);
  expect(query).toHaveBeenCalledWith('select $2, $1, $2', [1, 2]);
});
it('unwraps TypeORM UPDATE results including empty claims', async () => {
  const adapter = typeormAdapter({
    query: vi
      .fn()
      .mockResolvedValueOnce([[], 0])
      .mockResolvedValueOnce([[{ id: 'order' }], 1]),
  });
  expect(await adapter('UPDATE ...', [])).toEqual([]);
  expect(await adapter('UPDATE ...', [])).toEqual([{ id: 'order' }]);
});
