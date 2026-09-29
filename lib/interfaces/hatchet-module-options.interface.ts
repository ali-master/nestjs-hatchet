import type {
  CreateWorkerOpts,
  HatchetClient,
} from '@hatchet-dev/typescript-sdk/v1';

type ClientArgs = Parameters<typeof HatchetClient.init>;

/** Configure an SDK worker whose shutdown is managed by Nest. */
export interface HatchetWorkerOptions extends Omit<
  CreateWorkerOpts,
  'handleKill'
> {
  name: string;
  /** Maximum startup wait in milliseconds. Defaults to the SDK timeout. */
  readyTimeoutMs?: number;
}

/** Supply an existing client or the arguments for HatchetClient.init(). */
export type HatchetModuleOptions = {
  workers?: HatchetWorkerOptions[];
  /** Set false to defer worker startup until HatchetRegistry.start(). */
  autoStart?: boolean;
} & (
  | {
      client: HatchetClient;
      config?: never;
      options?: never;
      axiosConfig?: never;
    }
  | {
      client?: never;
      config?: ClientArgs[0];
      options?: ClientArgs[1];
      axiosConfig?: ClientArgs[2];
    }
);

/** Configuration provider for forRootAsync() with useClass or useExisting. */
export interface HatchetOptionsFactory {
  /** Resolve the client and worker settings during Nest initialization. */
  createHatchetOptions(): HatchetModuleOptions | Promise<HatchetModuleOptions>;
}
