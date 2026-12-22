import {
  Worker,
  StandaloneTask,
  InjectWorker,
  WorkerRef,
} from '@usex/nestjs-hatchet';
/** Bind to workers: [{name:"emails"}]. */
@Worker('emails')
export class Mailer {
  constructor(@InjectWorker('emails') readonly worker: WorkerRef) {}
  @StandaloneTask({ name: 'send' }) send() {
    return { ok: true };
  }
}
