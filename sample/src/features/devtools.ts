import { NestFactory, SerializedGraph } from '@nestjs/core';
import type { Type } from '@nestjs/common';
/** Use a producer-only development root to avoid starting live workers. */
export async function inspect(root: Type) {
  const app = await NestFactory.createApplicationContext(root, {
    snapshot: true,
  });
  try {
    return app.get(SerializedGraph).toJSON();
  } finally {
    await app.close();
  }
}
