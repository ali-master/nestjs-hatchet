import { prismaAdapter } from '../lib/outbox/index.js';
it('binds Prisma positional parameters without interpolation', async () => {
  const query = vi.fn().mockResolvedValue([{ id: 1 }]);
  const adapter = prismaAdapter({ $queryRawUnsafe: query });
  expect(await adapter('select $2, $1, $2', [1, 2])).toEqual([{ id: 1 }]);
  expect(query).toHaveBeenCalledWith('select $2, $1, $2', 1, 2);
});
