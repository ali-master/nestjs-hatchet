import { mikroOrmAdapter } from '../lib/outbox/index.js';
it('binds MikroORM positional parameters without interpolation', async () => {
  const query = vi.fn().mockResolvedValue([{ id: 1 }]);
  const adapter = mikroOrmAdapter({ execute: query });
  expect(await adapter('select $2, $1, $2', [1, 2])).toEqual([{ id: 1 }]);
  expect(query).toHaveBeenCalledWith('select ?, ?, ?', [2, 1, 2], 'all');
});
