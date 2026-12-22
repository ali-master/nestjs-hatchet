import {
  mikroOrmAdapter,
  type HatchetOutbox,
} from '@usex/nestjs-hatchet/outbox';
/** Enqueue in the transaction that updated the invoice. */
export function invoice(
  outbox: HatchetOutbox,
  tx: Parameters<typeof mikroOrmAdapter>[0],
  id: string,
) {
  return outbox.enqueue(mikroOrmAdapter(tx), {
    workflow: 'invoice',
    id,
    input: { id },
  });
}
