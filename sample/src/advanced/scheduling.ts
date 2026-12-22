import { randomUUID } from 'node:crypto';
import type { HatchetRegistry, HatchetResources } from '@usex/nestjs-hatchet';
import type { GreetingInput, GreetingOutput } from '../greeting.workflow.js';

/** Inspect a future run and disable a cron, then clean up both registrations. */
export async function scheduleGreetings(
  registry: HatchetRegistry,
  resources: HatchetResources,
) {
  const greeting = registry.getWorkflow<GreetingInput, GreetingOutput>(
    'greeting',
  );
  const later = await greeting.schedule(new Date(Date.now() + 3_600_000), {
    name: 'Sam',
  });
  try {
    const cron = await greeting.cron('sample-' + randomUUID(), '0 0 1 1 *', {
      name: 'Alex',
    });
    try {
      await resources.triggers.updateCron(cron.metadata.id, { enabled: false });
      const updated = await resources.crons.get(cron);
      const scheduled = await resources.schedules.get(later);
      return {
        scheduled: scheduled.metadata.id,
        cron: cron.metadata.id,
        enabled: updated.enabled,
      };
    } finally {
      await resources.crons.delete(cron);
    }
  } finally {
    await resources.schedules.delete(later);
  }
}
