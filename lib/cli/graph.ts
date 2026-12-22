import type { HatchetRegistry } from '../services/hatchet-registry.service.js';
type Flows = ReturnType<HatchetRegistry['describe']>;
/** Render declaration data with stable node IDs. Do not serialize executable code. */
export async function renderGraph(flows: Flows, format = 'mermaid') {
  if (format === 'json') return JSON.stringify(flows, null, 2);
  const groups = flows.map((flow, i) => {
    const ids = new Map(flow.steps.map((s, j) => [s.name, 'w' + i + 'n' + j]));
    return {
      name: 'cluster_' + i,
      graphAttributes: {
        label: [flow.name, flow.worker, flow.version]
          .filter(Boolean)
          .join(' · '),
      },
      nodes: flow.steps.map((step) => ({
        name: ids.get(step.name)!,
        attributes: {
          label: step.name,
          fillcolor: step.durable ? '#d1fae5' : '#e0ecff',
        },
      })),
      edges: flow.steps.flatMap((step) =>
        step.parents.map((parent) => ({
          tail: ids.get(parent)!,
          head: ids.get(step.name)!,
        })),
      ),
    };
  });
  if (format === 'mermaid') {
    const escape = (s: string) =>
      s.replace(/[^\p{L}\p{N} ._-]/gu, (c) => '#' + c.codePointAt(0) + ';');
    return [
      'flowchart TD',
      ...groups.flatMap((g) => [
        'subgraph ' + g.name + '["' + escape(g.graphAttributes.label) + '"]',
        ...g.nodes.map(
          (n) => n.name + '["' + escape(n.attributes.label) + '"]',
        ),
        ...g.edges.map((e) => e.tail + ' --> ' + e.head),
        'end',
      ]),
    ].join('\n');
  }
  if (format !== 'svg' && format !== 'html')
    throw Error('Use mermaid, json, svg or html');
  const viz = await (await import('@viz-js/viz')).instance();
  const svg = viz.renderString(
    {
      directed: true,
      graphAttributes: {
        fontname: 'Helvetica',
        color: '#afc8e9',
        style: 'rounded',
        pad: 0.4,
        ranksep: 0.6,
      },
      nodeAttributes: {
        fontname: 'Helvetica',
        shape: 'box',
        style: 'rounded,filled',
        color: '#759fd3',
        margin: '0.24,0.12',
      },
      edgeAttributes: { color: '#467bbc', arrowsize: 0.7 },
      subgraphs: groups,
    },
    { format: 'svg' },
  );
  if (format === 'svg') return svg;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Hatchet workflows</title>
<style>body{margin:0;font:16px system-ui;color:#162845}header{position:sticky;top:0;padding:16px;background:#f2f6fc;display:flex;align-items:center;gap:12px}input,button{padding:8px;font:inherit;border:1px solid #afc8e9;border-radius:8px;background:white}main{width:max-content;margin:auto}.dim{opacity:.18}</style>
<header><b>Hatchet workflows</b><input type="search" aria-label="Find a step" placeholder="Find a step"><button aria-label="Zoom out">−</button><button aria-label="Zoom in">+</button><small>Blue · task &nbsp; Green · durable</small></header>
<main>${svg.slice(svg.indexOf('<svg'))}</main>
<script>const svg=document.querySelector('svg'),width=svg.width.baseVal.value;let zoom=1;
document.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{zoom=Math.min(4,Math.max(.25,zoom*(i?1.25:.8)));svg.style.width=width*zoom+'px';svg.style.height='auto'});
document.querySelector('input').oninput=e=>document.querySelectorAll('.node').forEach(n=>n.classList.toggle('dim',!n.textContent.toLowerCase().includes(e.target.value.toLowerCase())))</script></html>`;
}
