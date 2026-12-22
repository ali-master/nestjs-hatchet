import {
  HatchetModule,
  InjectHatchet,
  type HatchetClient,
} from '@usex/nestjs-hatchet';
/** Configure independent tenants. */
export function importsFor(payments: HatchetClient, mail: HatchetClient) {
  return [
    HatchetModule.forRoot({ name: 'payments', client: payments }),
    HatchetModule.forRoot({ name: 'mail', client: mail }),
  ];
}
/** Submit a payment only to the payments tenant. */
export class Checkout {
  constructor(@InjectHatchet('payments') readonly client: HatchetClient) {}
}
