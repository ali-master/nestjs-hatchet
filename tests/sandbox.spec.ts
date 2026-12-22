import { Test } from '@nestjs/testing';
import { HatchetClient } from '../lib/index.js';
import { HatchetSandbox, Sandbox } from '../lib/sandbox/index.js';

afterEach(() => vi.restoreAllMocks());

it.each(['success', 'operation', 'cleanup', 'both'])(
  'terminates a sandbox exactly once on %s',
  async (phase) => {
    const client = {};
    const app = await Test.createTestingModule({
      providers: [HatchetSandbox, { provide: HatchetClient, useValue: client }],
    }).compile();
    const kill = vi.fn(async () => {
      if (phase === 'cleanup' || phase === 'both') throw new Error('cleanup');
    });
    const create = vi
      .spyOn(Sandbox, 'create')
      .mockResolvedValue({ kill } as unknown as Sandbox);
    try {
      const options = { provider: 'test' };
      const result = app.get(HatchetSandbox).run(options, async () => {
        if (phase === 'operation' || phase === 'both')
          throw new Error('operation');
        return 42;
      });
      if (phase === 'success') expect(await result).toBe(42);
      else if (phase === 'both')
        await expect(result).rejects.toMatchObject({
          errors: [new Error('operation'), new Error('cleanup')],
        });
      else await expect(result).rejects.toThrow(phase);
      expect(create).toHaveBeenCalledWith(client, options);
      expect(kill).toHaveBeenCalledOnce();
    } finally {
      await app.close();
    }
  },
);

it('exposes the runtime namespace for persistent sandboxes', async () => {
  const sandbox = { list: vi.fn().mockResolvedValue([]) };
  const app = await Test.createTestingModule({
    providers: [
      HatchetSandbox,
      { provide: HatchetClient, useValue: { sandbox } },
    ],
  }).compile();
  try {
    expect(await app.get(HatchetSandbox).workspaces.list()).toEqual([]);
    expect(sandbox.list).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});
