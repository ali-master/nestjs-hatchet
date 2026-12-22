import { readFileSync } from 'node:fs';
import type { HatchetConnectionOptions } from '@usex/nestjs-hatchet';

if (process.stdin.isTTY)
  throw new Error('Use npm run sample:local or pipe a local token to stdin');

/** Read one token for the selected module, even when several examples are imported. */
export const config: HatchetConnectionOptions = {
  token: readFileSync(0, 'utf8'),
};
