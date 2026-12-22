import { OnEvent } from '@usex/nestjs-hatchet';
/** Consume events from client.events.push. */
export class Receipts {
  @OnEvent('order:paid') receipt(input: { id: string }) {
    return input;
  }
}
