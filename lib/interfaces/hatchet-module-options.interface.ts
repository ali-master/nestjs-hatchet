import type {
  CreateWorkerOpts,
  HatchetClient,
} from '@hatchet-dev/typescript-sdk/v1';

type ClientArgs = Parameters<typeof HatchetClient.init>;
type ClientConfig = NonNullable<ClientArgs[0]>;

/** Explicit connection settings shared by local engines and Hatchet Cloud. */
export type HatchetConnectionOptions = Omit<
  ClientConfig,
  'healthcheck' | 'otel'
> & {
  token: string;
  healthcheck?: Partial<ClientConfig['healthcheck']>;
  otel?: Partial<ClientConfig['otel']>;
  /** Shared hostname or IP address without a scheme or port. Defaults to the token's hosts. */
  host?: string;
  /** Override the gRPC port. Defaults to 7077 with a shared host. */
  grpcPort?: number;
  /** Override the API port. Defaults to 8888 with a shared host. */
  apiPort?: number;
};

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
      /** Supply a token and optional overrides, or omit config to use SDK discovery. */
      config?: HatchetConnectionOptions;
      options?: ClientArgs[1];
      axiosConfig?: ClientArgs[2];
    }
);

/** Configuration provider for forRootAsync() with useClass or useExisting. */
export interface HatchetOptionsFactory {
  /** Resolve the client and worker settings during Nest initialization. */
  createHatchetOptions(): HatchetModuleOptions | Promise<HatchetModuleOptions>;
}
