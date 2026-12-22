import { SetMetadata } from '@nestjs/common';
type Schema = { parseAsync(value: unknown): Promise<unknown> };
const VALIDATE = Symbol('hatchet.validation');
/** Parse task inputs and optionally results with async Zod-compatible schemas. */
export const ValidateTask = (input: Schema, output?: Schema) =>
  SetMetadata(VALIDATE, { input, output });
/** Apply schemas to the logical input and output, leaving SDK context intact. */
export function validated(
  method: Function,
  invoke: (...args: unknown[]) => Promise<unknown>,
) {
  const schemas: { input: Schema; output?: Schema } | undefined =
    Reflect.getMetadata(VALIDATE, method);
  if (!schemas) return invoke;
  return async (input: unknown, context: unknown) => {
    const result = await invoke(await schemas.input.parseAsync(input), context);
    return schemas.output ? schemas.output.parseAsync(result) : result;
  };
}
