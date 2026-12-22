import { Module } from '@nestjs/common';
import { HatchetModule } from '@usex/nestjs-hatchet';
import { config } from './local.js';
import { Greetings, GreetingWorkflow } from './greeting.workflow.js';

/** Run the greeting workflow and event handler on one local worker. */
@Module({
  imports: [
    HatchetModule.forRoot({
      config,
      workers: [{ name: 'greetings', slots: 5 }],
    }),
  ],
  providers: [Greetings, GreetingWorkflow],
})
export class AppModule {}
