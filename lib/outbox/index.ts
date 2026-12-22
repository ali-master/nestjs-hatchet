import { randomUUID } from 'node:crypto';
import type { HatchetClient, InputType } from '@hatchet-dev/typescript-sdk/v1';
export type Query = (
  sql: string,
  params: unknown[],
) => Promise<Record<string, unknown>[]>;
export interface OutboxMessage {
  id?: string;
  workflow: string;
  input: InputType;
}
export const outboxSchema = `CREATE TABLE IF NOT EXISTS hatchet_outbox(
 id text PRIMARY KEY,workflow text NOT NULL,input jsonb NOT NULL,
 attempts int NOT NULL DEFAULT 0,available_at timestamptz NOT NULL DEFAULT now(),
 lease uuid, dead_at timestamptz, run_id text, created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX IF NOT EXISTS hatchet_due ON hatchet_outbox(available_at)
 WHERE dead_at IS NULL AND run_id IS NULL;`;
/** PostgreSQL outbox. Write via the caller's transaction and poll through an independent connection. */
export class HatchetOutbox {
  constructor(
    private readonly client: Pick<HatchetClient, 'runNoWait'>,
    private readonly db: Query,
    private readonly maxAttempts = 8,
    private readonly leaseMs = 60000,
  ) {
    if (
      !Number.isSafeInteger(maxAttempts) ||
      maxAttempts < 1 ||
      !Number.isSafeInteger(leaseMs) ||
      leaseMs < 1
    )
      throw new Error('Invalid outbox limits');
  }
  /** Use the business transaction's query function, never the relay pool. */
  async enqueue(
    tx: Query,
    { workflow, input, id = randomUUID() }: OutboxMessage,
  ) {
    if (!id.trim() || !workflow.trim())
      throw new Error('Missing workflow or message ID');
    const rows = await tx(
      `INSERT INTO hatchet_outbox(id,workflow,input) VALUES($1,$2,$3::jsonb)
 ON CONFLICT(id) DO UPDATE SET id=excluded.id WHERE hatchet_outbox.workflow=excluded.workflow AND hatchet_outbox.input=excluded.input RETURNING id`,
      [id, workflow, JSON.stringify(input)],
    );
    if (!rows.length)
      throw new Error('Outbox id reused for a different message');
    return id;
  }
  /** Claim one due record atomically. Lease fencing prevents stale acknowledgements. */
  async dispatch() {
    const lease = randomUUID();
    const [job] = await this.db(
      `UPDATE hatchet_outbox SET lease=$1::uuid,attempts=attempts+1,available_at=now()+$2*interval '1 millisecond'
 WHERE id=(SELECT id FROM hatchet_outbox WHERE available_at<=now() AND dead_at IS NULL AND run_id IS NULL
 ORDER BY available_at,id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id,workflow,input,attempts`,
      [lease, this.leaseMs],
    );
    if (!job) return false;
    const id = String(job.id);
    let runId: string;
    try {
      const ref = await this.client.runNoWait(
        String(job.workflow),
        job.input as InputType,
        { additionalMetadata: { outboxId: id } },
      );
      runId = await ref.getWorkflowRunId();
    } catch (error) {
      await this.db(
        `UPDATE hatchet_outbox SET lease=NULL,dead_at=CASE WHEN attempts>=$3 THEN now() END,
 available_at=now()+$4*interval '1 second' WHERE id=$1 AND lease=$2::uuid RETURNING id`,
        [
          id,
          lease,
          this.maxAttempts,
          Math.min(3600, 2 ** Number(job.attempts)),
        ],
      );
      throw error;
    }
    const ack = await this.db(
      'UPDATE hatchet_outbox SET run_id=$3,lease=NULL WHERE id=$1 AND lease=$2::uuid RETURNING id',
      [id, lease, runId],
    );
    if (!ack.length) throw new Error('Outbox lease expired');
    return true;
  }
  /** Requeue only an explicitly selected dead letter. */
  async replay(id: string) {
    const rows = await this.db(
      'UPDATE hatchet_outbox SET dead_at=NULL,attempts=0,available_at=now() WHERE id=$1 AND dead_at IS NOT NULL RETURNING id',
      [id],
    );
    return rows.length === 1;
  }
  /** Drain sequentially until the application requests shutdown. */
  async poll(
    signal: AbortSignal,
    onError: (error: unknown) => void,
    intervalMs = 1000,
  ) {
    const { setTimeout } = await import('node:timers/promises');
    while (!signal.aborted) {
      try {
        if (await this.dispatch()) continue;
      } catch (error) {
        onError(error);
      }
      try {
        await setTimeout(intervalMs, undefined, { signal });
      } catch (error) {
        if (!signal.aborted) throw error;
      }
    }
  }
}
/** Bind the TypeORM PostgreSQL transaction without importing the ORM. */
export function typeormAdapter(manager: {
  query(sql: string, params: unknown[]): Promise<Record<string, unknown>[]>;
}): Query {
  return async (sql, params) => {
    const result = await manager.query(sql, params);
    // TypeORM's PostgreSQL driver wraps UPDATE ... RETURNING in [rows, count].
    return Array.isArray(result[0]) && typeof result[1] === 'number'
      ? result[0]
      : result;
  };
}
/** Bind the Prisma PostgreSQL transaction without importing the ORM. */
export function prismaAdapter(manager: {
  $queryRawUnsafe<T>(sql: string, ...params: unknown[]): Promise<T>;
}): Query {
  return (sql, params) =>
    manager.$queryRawUnsafe<Record<string, unknown>[]>(sql, ...params);
}
/** Bind the MikroORM PostgreSQL transaction without importing the ORM. */
export function mikroOrmAdapter(manager: {
  execute(
    sql: string,
    params: unknown[],
    method: 'all',
  ): Promise<Record<string, unknown>[]>;
}): Query {
  return (sql, params) => {
    const ordered: unknown[] = [];
    const statement = sql.replace(/\$(\d+)/g, (_, n) => {
      ordered.push(params[Number(n) - 1]);
      return '?';
    });
    return manager.execute(statement, ordered, 'all');
  };
}
