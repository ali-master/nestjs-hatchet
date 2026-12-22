import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { type DynamicModule, Module, ParseUUIDPipe } from '@nestjs/common';
import {
  Args,
  GraphQLModule,
  ID,
  Mutation,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { MercuriusDriver, type MercuriusDriverConfig } from '@nestjs/mercurius';
import {
  HatchetClient,
  HatchetModule,
  HatchetResources,
  type HatchetModuleOptions,
} from '@usex/nestjs-hatchet';

/** Submit a known workflow and look up its status without holding the HTTP request open. */
@Resolver()
class GreetingsResolver {
  constructor(
    private readonly client: HatchetClient,
    private readonly resources: HatchetResources,
  ) {}

  /** Dispatch the greeting workflow registered by the sample worker. */
  @Mutation(() => ID)
  async submitGreeting(@Args('name', { type: () => String }) name: string) {
    const run = await this.client.runNoWait('greeting', { name });
    return run.getWorkflowRunId();
  }

  /** Reject malformed IDs before calling the REST API. */
  @Query(() => String)
  greetingStatus(@Args('id', { type: () => ID }, ParseUUIDPipe) id: string) {
    return this.resources.runs.get_status(id);
  }
}

/** Run GraphQL as a producer, separate from the worker process. */
@Module({
  providers: [GreetingsResolver],
})
export class AppModule {
  /** Reuse one resolver with either Nest GraphQL driver. */
  static register(
    driver: 'apollo' | 'mercurius',
    options: HatchetModuleOptions,
  ): DynamicModule {
    const graphql =
      driver === 'mercurius'
        ? GraphQLModule.forRoot<MercuriusDriverConfig>({
            driver: MercuriusDriver,
            autoSchemaFile: true,
          })
        : GraphQLModule.forRoot<ApolloDriverConfig>({
            driver: ApolloDriver,
            autoSchemaFile: true,
          });
    return {
      module: AppModule,
      imports: [HatchetModule.forRoot(options), graphql],
    };
  }
}
