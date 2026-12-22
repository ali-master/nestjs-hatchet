import {
  typeormAdapter,
  type HatchetOutbox,
} from '@usex/nestjs-hatchet/outbox';
/** Enqueue in the transaction that updated the invoice. */
export function invoice(
  outbox: HatchetOutbox,
  tx: Parameters<typeof typeormAdapter>[0],
  id: string,
) {
  return outbox.enqueue(typeormAdapter(tx), {
    workflow: 'invoice',
    id,
    input: { id },
  });
}
