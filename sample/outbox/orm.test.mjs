import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/postgresql';
import { DataSource } from 'typeorm';
import { PrismaClient } from '@prisma/client';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import {
  HatchetOutbox,
  outboxSchema,
  typeormAdapter,
  prismaAdapter,
  mikroOrmAdapter,
} from '@usex/nestjs-hatchet/outbox';

/** Write and roll back an invoice, then commit it and relay its event once. */
async function verify(id, adapter, manager, transaction) {
  const dispatched = [];
  const client = {
    runNoWait: async (workflow, input) => {
      dispatched.push({ workflow, input });
      return { getWorkflowRunId: () => id };
    },
  };
  const box = new HatchetOutbox(client, adapter(manager));
  const send = async (tx) => {
    const query = adapter(tx);
    await query('INSERT INTO "Invoice" (id) VALUES ($1) RETURNING id', [id]);
    await box.enqueue(query, { workflow: 'invoice', input: { id }, id });
  };
  await assert.rejects(
    transaction(async (tx) => {
      await send(tx);
      throw Error('abort');
    }),
    /abort/,
  );
  assert.equal(await box.dispatch(), false);
  await transaction(send);
  assert.equal(await box.dispatch(), true);
  assert.equal(await box.dispatch(), false);
  assert.deepEqual(dispatched, [{ workflow: 'invoice', input: { id } }]);
}

test('outbox transactions on PostgreSQL', async (t) => {
  const server = await new PostgreSqlContainer('postgres:16.11-alpine').start();
  t.after(() => server.stop());
  const url = server.getConnectionUri();
  const ds = await new DataSource({ type: 'postgres', url }).initialize();
  try {
    await ds.query(outboxSchema);
    await ds.query('CREATE TABLE "Invoice" (id text PRIMARY KEY)');
    await t.test('TypeORM', () =>
      verify('typeorm', typeormAdapter, ds.manager, (f) => ds.transaction(f)),
    );
    await t.test('Prisma', async () => {
      const prisma = new PrismaClient({ datasourceUrl: url });
      try {
        await verify('prisma', prismaAdapter, prisma, (f) =>
          prisma.$transaction(f),
        );
      } finally {
        await prisma.$disconnect();
      }
    });
    await t.test('MikroORM', async () => {
      const orm = await MikroORM.init({
        clientUrl: url,
        entities: [],
        discovery: { warnWhenNoEntities: false },
      });
      const em = orm.em.fork();
      try {
        await verify('mikro', mikroOrmAdapter, em, (f) => em.transactional(f));
      } finally {
        await orm.close(true);
      }
    });
  } finally {
    await ds.destroy();
  }
});
