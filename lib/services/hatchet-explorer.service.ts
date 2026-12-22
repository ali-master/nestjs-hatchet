import { applyPolicies, taskMetadata, quota } from '../decorators/policies.js';
import { HatchetExecutionContext } from '../context/execution.js';
import { LocalEvents } from '../events.js';
import { validated } from '../decorators/validate.js';
import { CONNECTION } from '../decorators/inject-hatchet.decorator.js';
import { WORKER } from '../decorators/worker.js';
import type { Declarations } from '@hatchet-dev/typescript-sdk/edge';
import type { BaseWorkflowDeclaration } from '@hatchet-dev/typescript-sdk/v1';
import { Injectable } from '@nestjs/common';
import {
  ContextIdFactory,
  SerializedGraph,
  DiscoveryService,
  ExternalContextCreator,
  MetadataScanner,
  ModuleRef,
} from '@nestjs/core';
import { HatchetFeature } from '../hatchet-feature.module.js';
import { paramsFactory, recordParams } from '../context/hatchet-params.js';

import type { WorkflowOptions } from '../decorators/workflow.decorator.js';
import {
  HATCHET_CONTEXT_TYPE,
  HATCHET_PARAMS,
  HATCHET_WORKFLOW,
} from '../hatchet.constants.js';
import { buildWorkflow, type Handler } from '../utils/build-workflow.js';

type Provider = ReturnType<DiscoveryService['getProviders']>[number];
type Entry = { worker?: string; workflow: BaseWorkflowDeclaration<any, any> };

/** Translate decorated Nest providers and feature registrations into SDK workflows. */
@Injectable()
export class HatchetExplorer {
  readonly quotas = new Map<
    string,
    import('@hatchet-dev/typescript-sdk/v1').CreateRateLimitOpts
  >();
  readonly events = new LocalEvents();
  private readonly inspected = new Set<string>();
  constructor(
    private readonly graph: SerializedGraph,
    private readonly execution: HatchetExecutionContext,
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly contexts: ExternalContextCreator,
  ) {}

  /** Collect each provider once, skipping duplicate aliases. */
  discover(client: Declarations, connectionName?: string): Entry[] {
    const entries: Entry[] = [];
    const seen = new Set<object>();
    const providers = this.discovery.getProviders();
    const roots = new Set<string | undefined>();
    for (const { token, instance } of providers) {
      if (token !== CONNECTION) continue;
      const { name } = instance as { name?: string };
      if (roots.has(name))
        throw new Error(
          'Duplicate Hatchet connection: ' + (name ?? '<default>'),
        );
      roots.add(name);
    }
    const matches = (name?: string) => {
      // Serverless declarations can use the default scope without a client root.
      if (name !== undefined && !roots.has(name))
        throw new Error('Unknown Hatchet connection: ' + name);
      return name === connectionName;
    };
    for (const wrapper of providers) {
      const { instance } = wrapper;
      if (
        wrapper.isAlias ||
        !instance ||
        typeof instance !== 'object' ||
        seen.has(instance)
      )
        continue;
      seen.add(instance);
      if (instance instanceof HatchetFeature) {
        if (matches(instance.connection)) entries.push(instance);
        continue;
      }
      const prototype = Object.getPrototypeOf(instance);
      if (!prototype?.constructor) continue;
      const group = Reflect.getMetadata(WORKER, prototype.constructor);
      const workflow: WorkflowOptions | undefined = Reflect.getMetadata(
        HATCHET_WORKFLOW,
        prototype.constructor,
      );
      const handlers: Handler[] = [];
      for (const method of this.scanner.getAllMethodNames(prototype)) {
        this.events.listen(
          JSON.stringify([wrapper.id, method]),
          instance,
          prototype[method],
          wrapper.isDependencyTreeStatic() && !wrapper.isTransient,
        );
        const metadata = taskMetadata(prototype[method], method);
        if (!metadata) continue;
        const standalone =
          'connection' in metadata.options ||
          metadata.kind.startsWith('standalone');
        if (
          !matches(
            (standalone
              ? 'connection' in metadata.options
                ? metadata.options.connection
                : undefined
              : workflow?.connection) ?? group?.connection,
          )
        )
          continue;
        const id = JSON.stringify([wrapper.id, method, connectionName]);
        if (!this.inspected.has(id) && this.graph.getNodeById(wrapper.id)) {
          const key =
            ('name' in metadata.options && metadata.options.name) || method;
          this.graph.insertEntrypoint(
            {
              type: 'hatchet',
              methodName: method,
              className: prototype.constructor.name,
              classNodeId: wrapper.id,
              metadata: {
                key,
                workflow: standalone ? key : workflow?.name,
                kind: metadata.kind,
                connection: connectionName,
              },
            },
            wrapper.id,
          );
          this.inspected.add(id);
        }
        const rate = quota(prototype[method]);
        if (rate) {
          const existing = this.quotas.get(rate.key);
          if (
            existing &&
            (existing.limit !== rate.limit ||
              existing.duration !== rate.duration)
          )
            throw new Error('Conflicting quota ' + rate.key);
          this.quotas.set(rate.key, rate);
        }
        const invoke = validated(prototype[method], this.wrap(wrapper, method));
        const fn: Handler['fn'] = (input, context) =>
          this.execution.task(context, () => {
            const ctx = context as { retryCount?: () => number } | undefined;
            const name =
              ('name' in metadata.options && metadata.options.name) || method;
            return this.events.attempt(
              {
                name,
                workflow: standalone ? name : workflow?.name,
                runId: this.execution.runId,
                attempt:
                  typeof ctx?.retryCount === 'function' ? ctx.retryCount() : 0,
                connection: connectionName,
              },
              () => invoke(input, context),
            );
          });
        switch (metadata.kind) {
          case 'standalone': {
            const {
              worker,
              connection: _connection,
              ...options
            } = metadata.options;
            entries.push({
              worker: worker ?? group?.name,
              workflow: client.task({ ...options, fn }),
            });
            break;
          }
          case 'standaloneDurable': {
            const {
              worker,
              connection: _connection,
              ...options
            } = metadata.options;
            entries.push({
              worker: worker ?? group?.name,
              workflow: client.durableTask({ ...options, fn }),
            });
            break;
          }
          case 'standaloneBatch': {
            const {
              worker,
              connection: _connection,
              ...options
            } = metadata.options;
            entries.push({
              worker: worker ?? group?.name,
              workflow: client.batchTask({ ...options, fn }),
            });
            break;
          }
          default:
            if (!workflow)
              throw new Error(
                `${prototype.constructor.name}.${method} requires @Workflow()`,
              );
            handlers.push({ ...metadata, method, fn });
        }
      }
      if (
        workflow &&
        (workflow.connection ?? group?.connection) === connectionName
      ) {
        const { worker, connection: _connection, ...options } = workflow;
        entries.push({
          worker: worker ?? group?.name,
          workflow: buildWorkflow(
            client,
            applyPolicies(prototype.constructor, options),
            handlers,
          ),
        });
      }
    }
    return entries;
  }

  /** Apply Nest enhancers and create a fresh DI context for scoped handlers. */
  private wrap(wrapper: Provider, method: string): Handler['fn'] {
    recordParams(wrapper.instance.constructor, method);
    /** Bind a method to its provider instance and current Nest scope. */
    const create = (
      host: any,
      id?: ReturnType<typeof ContextIdFactory.create>,
    ) =>
      this.contexts.create(
        host,
        host[method],
        method,
        HATCHET_PARAMS,
        paramsFactory,
        id,
        wrapper.id,
        undefined,
        HATCHET_CONTEXT_TYPE,
      );
    if (wrapper.isDependencyTreeStatic() && !wrapper.isTransient)
      return create(wrapper.instance);
    const ref = wrapper.host!.getProviderByKey<ModuleRef>(ModuleRef).instance;
    return async (input, context) => {
      const id = ContextIdFactory.create();
      ref.registerRequestByContextId({ input, context }, id);
      const host = await ref.resolve(wrapper.token, id);
      return create(host, id)(input, context);
    };
  }
}
