import { HatchetExceptionFilter, HatchetRequestError } from '../lib/index.js';
it('redacts upstream responses', () => {
  const reply = vi.fn();
  new HatchetExceptionFilter({ httpAdapter: { reply } } as never).catch(
    new HatchetRequestError('password'),
    { switchToHttp: () => ({ getResponse: () => 1 }) } as never,
  );
  expect(reply).toHaveBeenCalledWith(
    1,
    { statusCode: 502, message: 'Hatchet request failed' },
    502,
  );
});
