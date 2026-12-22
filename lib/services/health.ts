import { Injectable } from '@nestjs/common';
import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { HatchetRegistry } from './hatchet-registry.service.js';
/** Build Terminus-compatible indicators without requiring a second HTTP listener. */
@Injectable()
export class HatchetHealthIndicator {
  constructor(
    private readonly client: HatchetClient,
    private readonly registry: HatchetRegistry,
  ) {}
  /** Keep process liveness independent of a Hatchet outage. */
  liveness() {
    return { hatchetProcess: { status: 'up' as const } };
  }
  /** Probe tenant access through the SDK. Requires worker list permission. */
  checkConnection(timeout = 3000) {
    return this.check(
      'hatchet',
      async () => {
        await this.client.workers.list();
        return true;
      },
      timeout,
    );
  }
  /** Exclude paused, unhealthy and draining workers from traffic. */
  checkWorker(name: string, timeout = 3000) {
    return this.check(
      'worker:' + name,
      async () =>
        this.registry.workerState(name) === 'ready' &&
        !(await this.registry.getWorker(name).isPaused()) &&
        this.registry.workerState(name) === 'ready',
      timeout,
    );
  }
  private async check(
    key: string,
    probe: () => Promise<boolean>,
    timeout: number,
  ) {
    let timer: NodeJS.Timeout | undefined;
    try {
      const up = await Promise.race([
        probe(),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), timeout);
        }),
      ]);
      return { [key]: { status: up ? ('up' as const) : ('down' as const) } };
    } catch {
      return { [key]: { status: 'down' as const } };
    } finally {
      clearTimeout(timer);
    }
  }
}
