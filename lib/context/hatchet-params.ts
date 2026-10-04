import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum.js';
import type { ParamsFactory } from '@nestjs/core';
import { HATCHET_PARAMS } from '../hatchet.constants.js';

const INPUT = RouteParamtypes.BODY;
const CONTEXT = 1001;

export const paramsFactory: ParamsFactory = {
  /** Map Nest parameter metadata to the task input or SDK context. */
  exchangeKeyForValue(type: number, _data: unknown, args: unknown[]) {
    return args[type === INPUT ? 0 : 1];
  },
};

/** Expose input as a request body so Nest pipes can validate the DTO. */
export function recordParams(target: Function, method: string) {
  Reflect.defineMetadata(
    HATCHET_PARAMS,
    {
      [`${INPUT}:0`]: { index: 0, pipes: [] },
      [`${CONTEXT}:1`]: { index: 1, pipes: [] },
    },
    target,
    method,
  );
}
