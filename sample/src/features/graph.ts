import { inspect, renderGraph } from '@usex/nestjs-hatchet/inspector';
import entry from './inspect.js';
export async function diagram() {
  return renderGraph(await inspect(entry), 'svg');
}
