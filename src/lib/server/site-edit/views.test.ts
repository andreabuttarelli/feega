import { expect, it } from 'vitest';
import { parseView } from '../../../../inspect/src/host/data/view-spec';
import { Audience, runView } from './views';
import type { SiteHub } from './repo-port';
import type { Site } from './sites';

const spec = parseView(JSON.stringify({ title: 'Orders', source: { kind: 'http', url: 'https://api.shop.test/orders', headers: { authorization: 'Bearer ${STORE_KEY}' } }, show: { shape: 'table' } }));

it('reads a site view with the keys its developer published', async () => {
  if (!spec.ok) {
    throw new Error(spec.problem);
  }
  const sent: Record<string, string>[] = [];
  const http = async (_url: string, headers: Record<string, string>) => (sent.push(headers), { status: 200, text: '[{"id":1},{"id":2}]' });

  const result = await runView([{ id: 'orders', spec: spec.view }], 'orders', { hub: {} as SiteHub, site: {} as Site, values: { STORE_KEY: 'test-value' }, audience: Audience.Agency, http });

  expect(result).toMatchObject({ total: 2 });
  expect(sent).toEqual([{ authorization: 'Bearer test-value' }]);
});
