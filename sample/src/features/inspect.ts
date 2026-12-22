import { Task, Workflow } from '@usex/nestjs-hatchet';
import type { Inspection } from '@usex/nestjs-hatchet/inspector';
@Workflow({ name: 'checkout' })
class Order {
  @Task() validate() {}
  @Task({ parents: ['validate'] }) reserve() {}
  @Task({ parents: ['validate'] }) authorize() {}
  @Task({ parents: ['reserve', 'authorize'] }) confirm() {}
}
export default {
  providers: [Order],
  workers: [{ name: 'orders' }],
} satisfies Inspection;
