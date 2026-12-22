import {
  Worker,
  InjectWorker,
  WorkerRef,
  StandaloneTask,
} from '../lib/index.js';
import { setup } from './support/module.js';
it('assigns class tasks and resolves worker lazily', async () => {
  @Worker('mail')
  class Mail {
    constructor(@InjectWorker('mail') readonly ref: WorkerRef) {}
    @StandaloneTask({ name: 'send' }) send() {}
  }
  const { app, registry } = await setup([Mail], [{ name: 'mail' }]);
  await app.init();
  const { ref } = app.get(Mail);
  expect(() => ref.current).toThrow();
  await registry.start();
  expect(ref.current).toBe(registry.getWorker('mail'));
  await app.close();
});
