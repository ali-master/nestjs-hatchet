import { prismaAdapter, type HatchetOutbox } from '@usex/nestjs-hatchet/outbox';
/** Enqueue in the transaction that updated the invoice. */
export function invoice(
  outbox: HatchetOutbox,
  tx: Parameters<typeof prismaAdapter>[0],
  id: string,
) {
  return outbox.enqueue(prismaAdapter(tx), {
    workflow: 'invoice',
    id,
    input: { id },
  });
}
