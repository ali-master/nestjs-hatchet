import { renderGraph } from '../lib/cli/graph.js';
it('renders parent edges and safe labels in four formats', async () => {
  const flows = [
    {
      name: 'invoice',
      worker: 'mail',
      version: undefined,
      connection: undefined,
      onSuccess: false,
      onFailure: false,
      steps: [
        { name: 'a', parents: [], durable: false },
        { name: '<script>bad()</script>', parents: ['a'], durable: true },
      ],
    },
  ];
  expect(await renderGraph(flows)).toContain('w0n0 --> w0n1');
  expect(JSON.parse(await renderGraph(flows, 'json'))[0].name).toBe('invoice');
  expect(await renderGraph(flows, 'svg')).toContain('<svg');
  const page = await renderGraph(flows, 'html');
  expect(page).toContain('Zoom in');
  expect(page).not.toContain('<script>bad()');
});
