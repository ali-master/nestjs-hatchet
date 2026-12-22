import { resolve } from 'node:path';
import { SchematicTestRunner } from '@angular-devkit/schematics/testing';
it.each(['nest-add', 'task', 'workflow', 'cron', 'worker'])(
  'generates %s safely',
  async (kind) => {
    const runner = new SchematicTestRunner(
      'hatchet',
      resolve('schematics/collection.json'),
    );
    const tree = await runner.runSchematic(kind, { name: 'orders' });
    expect(tree.readContent(tree.files[0])).toContain('@usex/nestjs-hatchet');
    await expect(
      runner.runSchematic(kind, { name: 'orders' }, tree),
    ).rejects.toThrow('already exists');
    await expect(
      runner.runSchematic(kind, { name: '../oops' }),
    ).rejects.toThrow();
  },
);
