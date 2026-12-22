import { Test } from '@nestjs/testing';
import { Controller, Post } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ApiHatchetRun } from '../lib/swagger.js';
it('documents async workflow results', async () => {
  class Dto {}
  @Controller()
  class Submit {
    @Post('pay') @ApiHatchetRun('pay', Dto) pay() {}
  }
  const mod = await Test.createTestingModule({
    controllers: [Submit],
  }).compile();
  const app = mod.createNestApplication();
  try {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().build(),
    );
    expect(doc.paths['/pay'].post?.responses[202]).toMatchObject({
      description: 'Accepted by Hatchet',
    });
  } finally {
    await app.close();
  }
});
