import type { Pool, PoolClient } from 'pg';
import { HatchetClient } from '@usex/nestjs-hatchet';
import { HatchetOutbox } from '@usex/nestjs-hatchet/outbox';
export const relay = (client: HatchetClient, pool: Pool) =>
  new HatchetOutbox(
    client,
    async (sql, args) => (await pool.query(sql, args)).rows,
  );
/** Call between BEGIN and COMMIT after the order insert. */
export function paid(tx: PoolClient, outbox: HatchetOutbox, id: string) {
  return outbox.enqueue(async (sql, args) => (await tx.query(sql, args)).rows, {
    id,
    workflow: 'paid',
    input: { id },
  });
}
