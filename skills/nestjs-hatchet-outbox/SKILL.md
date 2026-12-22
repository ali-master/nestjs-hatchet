---
name: nestjs-hatchet-outbox
description: "Implement or troubleshoot PostgreSQL transactional delivery with @usex/nestjs-hatchet/outbox. Use for enqueueing through Prisma, TypeORM, MikroORM or pg, relay retries, duplicate sends and dead-letter recovery."
---

# Coordinate a database write and a Hatchet submission

Use the PostgreSQL outbox when a rollback must also discard a pending workflow request. This pattern gives at-least-once delivery. A later workflow failure cannot roll back an already committed business write.

## Write through the transaction

Locate the transaction that owns the business change and its existing migration system. Apply the exported `outboxSchema` through a reviewed database migration before enabling the relay. Keep one stable message ID per logical event. Choose a new ID for a legitimate new event.

The example targets `@usex/nestjs-hatchet` 0.3.0 with TypeORM and a table named `invoices`. Adapt the write to the application's schema. Use the same database for the writer and relay.

```ts
import type { DataSource } from 'typeorm';
import type { HatchetClient } from '@usex/nestjs-hatchet';
import { HatchetOutbox, typeormAdapter } from '@usex/nestjs-hatchet/outbox';

export function invoiceOutbox(db: DataSource, client: HatchetClient) {
  return new HatchetOutbox(client, typeormAdapter(db.manager));
}

export function createInvoice(db: DataSource, outbox: HatchetOutbox, id: string) {
  return db.transaction(async (tx) => {
    await tx.query('INSERT INTO invoices (id) VALUES ($1)', [id]);
    const eventId = `invoice-created:${id}`;
    return outbox.enqueue(typeormAdapter(tx), {
      id: eventId,
      workflow: 'send-invoice',
      input: { invoiceId: id, eventId },
    });
  });
}
```

The constructor takes the independent relay connection. The first argument to `enqueue` must use the active transaction. Direct calls to `runNoWait` inside the transaction can leave a submitted run after rollback.

| Database access | Writer passed to `enqueue` | Relay connection |
| --- | --- | --- |
| TypeORM | `typeormAdapter(tx)` in `db.transaction` | `typeormAdapter(db.manager)` |
| Prisma | `prismaAdapter(tx)` in `prisma.$transaction` | `prismaAdapter(prisma)` |
| MikroORM | `mikroOrmAdapter(tx)` in `em.transactional` | Adapter over a separate SQL entity manager |
| node-postgres | `async (sql, args) => (await tx.query(sql, args)).rows` on a checked-out client after BEGIN | Same wrapper over the pool |

## Run and verify the relay

- Run `outbox.poll(signal, reportError)` in a separate process or a Nest-managed background loop. Retain the promise, abort the signal on shutdown and await completion. Awaiting the entire poll loop during bootstrap prevents startup.
- A claim has a finite lease. Keep submission timeouts shorter than the lease. A crash after Hatchet accepts a request but before the relay stores the run ID can cause another submission. Deduplicate the business action using the stable event ID.
- On a disposable database, roll back after enqueue and verify `dispatch()` finds nothing. Commit another event and verify competing relays claim it once under normal conditions. Simulate a submission failure and check retries.
- Inspect rows with `dead_at IS NOT NULL` after exhausted attempts. Diagnose the cause and check for a prior successful external effect before an authorized `replay(id)`. Replay requeues the message. A stored run ID confirms submission. Check the run status separately for completion.

[Three ORM transaction tests](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/sample/outbox/orm.test.mjs) · [Relay recovery tests](https://github.com/ali-master/nestjs-hatchet/blob/v0.3.0/tests/outbox.spec.ts)
