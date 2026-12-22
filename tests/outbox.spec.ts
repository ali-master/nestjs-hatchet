import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';
import {
  HatchetOutbox,
  outboxSchema,
  type Query,
} from '../lib/outbox/index.js';
it.runIf(process.env.TEST_CONTAINERS === '1')(
  'rolls back, races two pollers, retries and replays dead letters',
  async () => {
    const db = await new PostgreSqlContainer('postgres:16.11-alpine').start();
    const pool = new Pool({ connectionString: db.getConnectionUri() });
    try {
      await pool.query(outboxSchema);
      const sql: Query = async (s, p) => (await pool.query(s, p)).rows;
      const send = vi
        .fn()
        .mockRejectedValueOnce(Error('down'))
        .mockResolvedValue({ getWorkflowRunId: () => 'run' });
      const outbox = new HatchetOutbox({ runNoWait: send }, sql, 1);
      const job = { id: 'a', input: { id: 'a' }, workflow: 'charge' };
      const tx = await pool.connect();
      try {
        await tx.query('BEGIN');
        await outbox.enqueue(async (s, p) => (await tx.query(s, p)).rows, job);
        expect(await outbox.dispatch()).toBe(false);
        await tx.query('ROLLBACK');
      } finally {
        tx.release();
      }
      expect(await outbox.dispatch()).toBe(false);
      await outbox.enqueue(sql, job);
      await outbox.enqueue(sql, job);
      await expect(
        outbox.enqueue(sql, { ...job, workflow: 'different' }),
      ).rejects.toThrow();
      await expect(outbox.dispatch()).rejects.toThrow('down');
      expect(await outbox.dispatch()).toBe(false);
      expect(await outbox.replay('a')).toBe(true);
      expect(
        (await Promise.all([outbox.dispatch(), outbox.dispatch()])).sort(),
      ).toEqual([false, true]);
      expect(send).toHaveBeenCalledTimes(2);
      expect(
        (await pool.query('select run_id from hatchet_outbox')).rows[0].run_id,
      ).toBe('run');
    } finally {
      await pool.end();
      await db.stop();
    }
  },
  180000,
);
