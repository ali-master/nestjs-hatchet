import { OnEvent } from '../lib/index.js';
import { setup } from './support/module.js';
it('registers events as standalone triggers', async () => {
  class A {
    @OnEvent('order:paid') receipt() {}
  }
  const { app, registry } = await setup([A]);
  await app.init();
  expect(registry.getTask('receipt').definition.on).toEqual({
    event: 'order:paid',
  });
  await app.close();
});
