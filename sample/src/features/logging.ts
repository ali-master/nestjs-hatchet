import { HatchetLogger } from '@usex/nestjs-hatchet';
export const logs = {
  provide: HatchetLogger,
  useFactory: () =>
    new HatchetLogger({
      info: (fields) => console.info(fields),
      error: (fields) => console.error(fields),
    }),
};
