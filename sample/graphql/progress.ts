import { Args, Resolver, Subscription } from '@nestjs/graphql';
import { HatchetStreams } from '@usex/nestjs-hatchet';
/** Register on a subscription-enabled driver with a run ownership guard. */
@Resolver()
export class ProgressResolver {
  constructor(private readonly streams: HatchetStreams) {}
  @Subscription(() => String) progress(@Args('runId') runId: string) {
    return this.streams.subscription(runId);
  }
}
