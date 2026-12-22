import { Cron, Every, HatchetResources } from '@usex/nestjs-hatchet';
/** Run reports on server time. */
export class Reports {
  @Cron('0 8 * * *', { timezone: 'Asia/Tehran' }) daily() {
    return { period: 'day' };
  }
  @Every('30m') sync() {
    return { period: 'half hour' };
  }
}
export function enableCron(
  resources: HatchetResources,
  id: string,
  enabled: boolean,
) {
  return resources.triggers.updateCron(id, { enabled });
}
