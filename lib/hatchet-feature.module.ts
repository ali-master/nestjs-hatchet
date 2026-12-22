import { referenceToken, type Reference } from './references.js';
import type { BaseWorkflowDeclaration } from '@hatchet-dev/typescript-sdk/v1';
import {
  type DynamicModule,
  type FactoryProvider,
  Inject,
  Module,
  type ModuleMetadata,
} from '@nestjs/common';

type Declaration = BaseWorkflowDeclaration<any, any>;

/** Build a native SDK declaration from dependencies available to the feature module. */
export interface HatchetFeatureOptions
  extends
    Pick<ModuleMetadata, 'imports'>,
    Pick<FactoryProvider<Declaration>, 'inject' | 'useFactory'> {
  name: string;
  worker?: string;
  connection?: string;
}

/** Return the Nest provider token for a workflow exported by forFeature(). */
export const getWorkflowToken = (name: string, connection?: string) =>
  connection === undefined
    ? `HatchetWorkflow:${name}`
    : `HatchetNamedWorkflow:${JSON.stringify([connection, name])}`;

/** Inject a native workflow by its registered feature name. */
export const InjectWorkflow = (name: string | Reference, connection?: string) =>
  Inject(
    typeof name === 'string'
      ? getWorkflowToken(name, connection)
      : referenceToken(name, connection),
  );

/** Pair a feature declaration with its worker assignment for discovery. */
export class HatchetFeature {
  constructor(
    readonly workflow: Declaration,
    readonly worker?: string,
    readonly connection?: string,
  ) {}
}

/** Expose native workflows to consumers without creating another root client. */
@Module({})
export class HatchetFeatureModule {
  /** Register the factory and verify that the declaration matches its injection name. */
  static register({
    name,
    worker,
    connection,
    imports,
    inject,
    useFactory,
  }: HatchetFeatureOptions): DynamicModule {
    const token = getWorkflowToken(name, connection);
    return {
      module: HatchetFeatureModule,
      imports,
      providers: [
        { provide: token, inject, useFactory },
        {
          provide: HatchetFeature,
          inject: [token],
          useFactory: (workflow: Declaration) => {
            if (workflow.name !== name)
              throw new Error(
                `Expected workflow "${name}", received "${workflow.name}"`,
              );
            return new HatchetFeature(workflow, worker, connection);
          },
        },
      ],
      exports: [token],
    };
  }
}
