import { Injectable } from '@nestjs/common';
import {
  Workflow,
  Task,
  StandaloneTask,
  type Context,
} from '@usex/nestjs-hatchet';

export type GreetingInput = { name: string };
export type GreetingOutput = {
  normalize: GreetingInput;
  greet: { message: string };
};

/** Share greeting logic between the event handler and the DAG. */
@Injectable()
export class Greetings {
  /** Greet a user when Hatchet receives a user:created event. */
  @StandaloneTask({
    name: 'say-hello',
    on: { event: 'user:created' },
    retries: 2,
  })
  hello({ name }: GreetingInput) {
    return { message: `Hello, ${name}!` };
  }
}

/** Pass normalized input between two dependent tasks. */
@Workflow({ name: 'greeting', taskDefaults: { retries: 2 } })
export class GreetingWorkflow {
  constructor(private readonly greetings: Greetings) {}

  /** Trim the name before downstream tasks read it. */
  @Task()
  normalize({ name }: GreetingInput) {
    return { name: name.trim() };
  }

  /** Read the parent task's output and format the greeting. */
  @Task({ parents: ['normalize'] })
  async greet(_input: GreetingInput, ctx: Context<GreetingInput>) {
    return this.greetings.hello(
      await ctx.parentOutput<GreetingInput>('normalize'),
    );
  }
}
