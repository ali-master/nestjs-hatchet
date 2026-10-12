import { HatchetModule, type HatchetClient } from '../lib/index.js';

/** Check that a client with inferred middleware fields satisfies root options. */
export function withMiddleware(client: HatchetClient) {
  const configured = client.withMiddleware({
    before: (input) => ({ ...input, origin: 'nest' }),
  });
  return HatchetModule.forRoot({ client: configured });
}
