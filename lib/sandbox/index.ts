import { Sandbox, type SandboxOpts } from '@hatchet-dev/sandbox';
import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { Injectable } from '@nestjs/common';

/** Manage ephemeral workspaces on the sandbox provider configured for this tenant. */
@Injectable()
export class HatchetSandbox {
  constructor(private readonly client: HatchetClient) {}

  /** Create a workspace for one operation and terminate it even if the operation fails. */
  async run<T>(
    options: SandboxOpts,
    operation: (sandbox: Sandbox) => Promise<T>,
  ): Promise<T> {
    const sandbox = await Sandbox.create(this.client, options);
    let result: T;
    try {
      result = await operation(sandbox);
    } catch (error) {
      try {
        await sandbox.kill();
      } catch (cleanup) {
        throw new AggregateError(
          [error, cleanup],
          'Sandbox operation and cleanup failed',
        );
      }
      throw error;
    }
    await sandbox.kill();
    return result;
  }
}
export { Sandbox, type SandboxOpts };
