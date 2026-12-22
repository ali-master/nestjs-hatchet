import { HatchetLogger } from '../lib/index.js';
it('sends failures to the error sink without secrets', () => {
  const sink = { info: vi.fn(), error: vi.fn() };
  new HatchetLogger(sink).record({
    kind: 'task.failed',
    name: 'send',
    error: 'secret',
  });
  expect(sink.error).toHaveBeenCalledOnce();
  expect(JSON.stringify(sink.error.mock.calls)).not.toContain('secret');
});
