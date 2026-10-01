import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { Inject } from '@nestjs/common';

/** Inject the SDK client configured by the root Hatchet module. */
export const InjectHatchet = () => Inject(HatchetClient);
