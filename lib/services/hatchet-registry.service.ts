import {
  HatchetClient,
  normalizeWorkflow,
  TaskWorkflowDeclaration,
  type Worker,
  type BaseWorkflowDeclaration,
  type InputType,
  type OutputType,
} from '@hatchet-dev/typescript-sdk/v1';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { CONNECTION } from '../decorators/inject-hatchet.decorator.js';
import { HATCHET_MODULE_OPTIONS } from '../hatchet.constants.js';
import type { HatchetModuleOptions } from '../interfaces/hatchet-module-options.interface.js';
import { HatchetExplorer } from './hatchet-explorer.service.js';

type Declaration = BaseWorkflowDeclaration<any, any>;

/** Look up workflow declarations and coordinate worker startup and shutdown. */
@Injectable()
export class HatchetRegistry
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(HatchetRegistry.name);
  private readonly workflows = new Map<string, Declaration>();
  private readonly assignments = new Map<string, Declaration[]>();
  private readonly workers = new Map<string, Worker>();
  private readonly stopped = new Set<string>();
  private readonly ready = new Set<string>();
  /** Report local readiness without starting the worker. */
  workerState(name: string) {
    if (!this.assignments.has(name)) return 'unknown';
    if (this.stopped.has(name)) return 'stopped';
    if (this.shutdown) return 'draining';
    return this.ready.has(name)
      ? 'ready'
      : this.workers.has(name)
        ? 'starting'
        : 'idle';
  }
  private startup?: Promise<void>;
  private shutdown?: Promise<void>;

  constructor(
    @Inject(HATCHET_MODULE_OPTIONS)
    private readonly options: HatchetModuleOptions,
    private readonly client: HatchetClient,
    private readonly explorer: HatchetExplorer,
    @Inject(CONNECTION) readonly connection: { name?: string } = {},
  ) {}

  /** Validate names and worker assignments before opening worker connections. */
  onModuleInit() {
    const workers = this.options.workers ?? [];
    for (const { name, workflows, readyTimeoutMs } of workers) {
      if (!name.trim() || this.assignments.has(name))
        throw new Error(`Invalid or duplicate worker "${name}"`);
      if (
        readyTimeoutMs !== undefined &&
        (!Number.isFinite(readyTimeoutMs) || readyTimeoutMs <= 0)
      )
        throw new Error(`Invalid readyTimeoutMs for "${name}"`);
      this.assignments.set(name, []);
      for (const workflow of workflows ?? [])
        this.add(normalizeWorkflow(workflow), name);
    }
    for (const { workflow, worker } of this.explorer.discover(
      this.client,
      this.connection.name,
    )) {
      if (worker === undefined && workers.length > 1)
        throw new Error(`Specify a worker for "${workflow.name}"`);
      this.add(workflow, worker ?? workers[0]?.name);
    }
    for (const [name, workflows] of this.assignments) {
      if (!workflows.length)
        throw new Error(`Worker "${name}" has no workflows`);
    }
  }

  /** Index a unique declaration and attach it to its assigned worker, if any. */
  private add(workflow: Declaration, worker?: string) {
    const name = workflow.name;
    if (!name.trim() || this.workflows.has(name))
      throw new Error(`Invalid or duplicate workflow "${name}"`);
    if (worker !== undefined) {
      const group = this.assignments.get(worker);
      if (!group) throw new Error(`Unknown worker "${worker}" for "${name}"`);
      group.push(workflow);
    }
    this.workflows.set(name, workflow);
  }

  /** Return the local SDK declaration after module initialization. Throws for unknown names. */
  getWorkflow<
    I extends InputType = InputType,
    O extends OutputType = OutputType,
  >(name: string): BaseWorkflowDeclaration<I, O> {
    const workflow = this.workflows.get(name);
    if (!workflow) throw new Error(`Unknown workflow "${name}"`);
    return workflow;
  }

  /** Describe local declarations without serializing inputs, credentials or handlers. */
  describe() {
    return [...this.workflows].map(([name, { definition: d }]) => ({
      name,
      connection: this.connection.name,
      version: d.version,
      worker: [...this.assignments].find(([, items]) =>
        items.some((item) => item.name === name),
      )?.[0],
      steps: [...d._tasks, ...d._durableTasks].map((step) => ({
        name: step.name ?? name,
        durable: d._durableTasks.some((t) => t.name === step.name),
        parents: (step.parents ?? []).map((parent) => parent.name ?? name),
      })),
      onSuccess: !!d.onSuccess,
      onFailure: !!d.onFailure,
    }));
  }

  /** Resolve a standalone task for composition into a dynamic DAG. */
  getTask<I extends InputType = InputType, O extends OutputType = OutputType>(
    name: string,
  ): TaskWorkflowDeclaration<I, O> {
    const declaration = this.getWorkflow<I, O>(name);
    if (!(declaration instanceof TaskWorkflowDeclaration))
      throw new Error(`Workflow "${name}" is not a standalone task`);
    return declaration;
  }

  /** Return a managed SDK worker or throw if it is missing or stopped. */
  getWorker(name: string): Worker {
    const worker = this.workers.get(name);
    if (!worker || this.stopped.has(name))
      throw new Error(`Worker "${name}" is not running`);
    return worker;
  }

  /** Wait for worker readiness unless automatic startup is disabled. */
  async onApplicationBootstrap() {
    if (this.options.autoStart !== false) await this.start();
  }

  /** Start all workers once. Concurrent callers share the same readiness promise. */
  start(): Promise<void> {
    if (this.shutdown) throw new Error('Hatchet registry is closed');
    return (this.startup ??= this.startWorkers());
  }

  /** Wait for each worker to become ready and roll back the group on startup failure. */
  private async startWorkers() {
    let starting: string | undefined;
    try {
      if (this.assignments.size)
        for (const quota of this.explorer.quotas.values())
          await this.client.ratelimits.upsert(quota);
      for (const { name, readyTimeoutMs, ...options } of this.options.workers ??
        []) {
        starting = name;
        const worker = await this.client.worker(name, {
          ...options,
          workflows: this.assignments.get(name),
          handleKill: false,
        });
        this.workers.set(name, worker);
        // start() lives for the lifetime of the worker. Only readiness gates Nest bootstrap.
        const exit = worker.start().then(() => {
          throw new Error(`Worker "${name}" exited`);
        });
        const ready = worker
          .waitUntilReady(readyTimeoutMs)
          .then(() => undefined);
        await Promise.race([exit, ready]);
        this.ready.add(name);
        await this.explorer.events.emit({
          kind: 'worker.ready',
          connection: this.connection.name,
          name,
        });
        void exit.catch((error) => {
          if (this.workers.get(name) === worker) {
            this.logger.error(`Worker "${name}" stopped unexpectedly`, error);
            this.stopped.add(name);
            void this.explorer.events.emit({
              kind: 'worker.error',
              connection: this.connection.name,
              name,
              error,
            });
          }
        });
      }
    } catch (error) {
      if (starting !== undefined) {
        this.stopped.add(starting);
        await this.explorer.events.emit({
          kind: 'worker.error',
          name: starting,
          connection: this.connection.name,
          error,
        });
      }
      try {
        await this.stopWorkers();
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          'Hatchet startup and cleanup failed',
        );
      }
      throw error;
    }
  }

  /** Drain all workers. A stopped registry cannot be restarted. */
  stop(): Promise<void> {
    return (this.shutdown ??= (async () => {
      await this.startup?.catch(() => undefined);
      await this.stopWorkers();
    })());
  }

  /** Attempt every shutdown and report all failures in one AggregateError. */
  private async stopWorkers() {
    const workers = [...this.workers];
    this.workers.clear();
    const results = await Promise.allSettled(
      workers.map(async ([name, worker]) => {
        const info = { connection: this.connection.name, name };
        await this.explorer.events.emit({ ...info, kind: 'worker.draining' });
        try {
          await worker.stop();
          this.stopped.add(name);
          await this.explorer.events.emit({ ...info, kind: 'worker.shutdown' });
        } catch (error) {
          await this.explorer.events.emit({
            ...info,
            kind: 'worker.error',
            error,
          });
          throw error;
        }
      }),
    );
    const errors = results
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason);
    if (errors.length)
      throw new AggregateError(errors, 'Failed to stop Hatchet workers');
  }

  /** Wait for in-flight tasks to drain when Nest shuts down. */
  onModuleDestroy() {
    return this.stop();
  }
}
