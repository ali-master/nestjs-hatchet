import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { Inject } from '@nestjs/common';

/** Internal identity independent of async client configuration. */
export const CONNECTION = Symbol('hatchet.connection');

/** Keep the original class token for the default connection. */
export function connectionToken<T extends Function>(
  provider: T,
  name?: string,
) {
  if (name === undefined) return provider;
  if (!name.trim()) throw new Error('Empty Hatchet connection name');
  return 'Hatchet:' + provider.name + ':' + name;
}

/** Resolve a named client token for factories and tests. */
export const getHatchetToken = (name?: string) =>
  connectionToken(HatchetClient, name);
/** Inject a configured SDK client. */
export const InjectHatchet = (name?: string) => Inject(getHatchetToken(name));
