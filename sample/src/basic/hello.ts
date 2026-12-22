import { Injectable, Module } from '@nestjs/common';
import { HatchetModule, StandaloneTask } from '@usex/nestjs-hatchet';
import { config } from '../local.js';

/** A single task needs no workflow class. */
@Injectable()
export class Greetings {
  /** Format the submitted name. */
  @StandaloneTask({ name: 'hello' })
  hello({ name }: { name: string }) {
    return { message: `Hello, ${name}!` };
  }
}

/** Start one worker with a single task. */
@Module({
  imports: [
    HatchetModule.forRoot({ config, workers: [{ name: 'hello-worker' }] }),
  ],
  providers: [Greetings],
})
export class HelloModule {}
