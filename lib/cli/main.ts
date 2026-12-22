#!/usr/bin/env node
import { renderGraph } from './graph.js';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { inspect } from './inspect.js';
/** Inspect an explicit producer-safe entry without reading credentials. */
async function main([command, entry, format]: string[]) {
  if (command === 'doctor') {
    const require = createRequire(import.meta.url);
    const versions = [
      '@nestjs/core',
      '@nestjs/common',
      '@hatchet-dev/typescript-sdk',
    ].map((p) => p + ' ' + require.resolve(p));
    console.log(['Node ' + process.version, ...versions].join('\n'));
    if (!entry) return;
  }
  if (!['doctor', 'list', 'validate', 'graph'].includes(command) || !entry)
    throw Error(
      'Usage: nestjs-hatchet doctor [entry.js] | list|validate|graph entry.js [mermaid|json|svg|html]',
    );
  const flows = await inspect(
    (await import(pathToFileURL(resolve(entry)).href)).default,
  );
  if (command === 'graph') return console.log(await renderGraph(flows, format));
  console.log(
    command === 'list'
      ? flows
          .map((w) =>
            [w.name, w.worker ?? 'producer', w.steps.length].join('\t'),
          )
          .join('\n')
      : 'Validated ' + flows.length + ' workflow(s)',
  );
}
main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
