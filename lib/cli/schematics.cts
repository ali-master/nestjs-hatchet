import type { Rule } from '@angular-devkit/schematics';
type Options = { name?: string; sourceRoot?: string; path?: string };
/** Generate standalone providers and leave the module selection explicit. */
function generator(kind: 'workflow' | 'worker' | 'task' | 'cron' | 'module') {
  return ({ name = 'hatchet', sourceRoot = 'src', path = '' }: Options): Rule =>
    (tree) => {
      if (!/^[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*$/.test(name))
        throw Error('Use an alphanumeric or kebab-case name');
      const dir = [sourceRoot, path].filter(Boolean).join('/');
      if (
        !/^[a-zA-Z0-9_./-]+$/.test(dir) ||
        dir.startsWith('/') ||
        dir.split('/').includes('..')
      )
        throw Error('Expected a relative source path');
      const file = dir + '/' + name + '.' + kind + '.ts';
      if (tree.exists(file)) throw Error('File already exists: ' + file);
      const label = (name + '-' + kind).replace(/(^|-)(.)/g, (_, p, c) =>
        c.toUpperCase(),
      );
      const imports = {
        workflow: 'Workflow, Task',
        worker: 'Worker, StandaloneTask',
        task: 'StandaloneTask',
        cron: 'Cron, StandaloneTask',
        module: 'HatchetModule, type HatchetConnectionOptions',
      };
      let source =
        'import { ' + imports[kind] + " } from '@usex/nestjs-hatchet';\n\n";
      if (kind === 'module')
        source +=
          '/** Add the returned module to AppModule imports. */\nexport function registerHatchet(config: HatchetConnectionOptions) {\n  return HatchetModule.forRoot({ config });\n}\n';
      else {
        if (kind === 'workflow')
          source += "@Workflow({ name: '" + name + "' })\n";
        if (kind === 'worker') source += "@Worker('" + name + "')\n";
        source += 'export class ' + label + ' {\n';
        if (kind === 'cron') source += "  @Cron('0 8 * * *')\n";
        source +=
          kind === 'workflow'
            ? '  @Task()\n'
            : "  @StandaloneTask({ name: '" + name + "' })\n";
        source +=
          '  execute(input: Record<string, unknown>) {\n    return input;\n  }\n}\n';
      }
      tree.create(file, source);
    };
}
export const install = generator('module');
export const task = generator('task');
export const workflow = generator('workflow');
export const worker = generator('worker');
export const cron = generator('cron');
