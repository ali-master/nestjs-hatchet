import {
  HatchetModule,
  workflowContract,
  InjectWorkflow,
  type WorkflowRef,
} from '@usex/nestjs-hatchet';
const charge = workflowContract<{ order: string }, { receipt: string }>(
  'charge',
);
export const payments = HatchetModule.forRoot({ refs: [charge] });
/** Produce a typed request without importing the worker. */
export class Orders {
  constructor(
    @InjectWorkflow(charge) private readonly ref: WorkflowRef<typeof charge>,
  ) {}
  pay(order: string) {
    return this.ref.run({ order });
  }
}
