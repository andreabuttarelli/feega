import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/cloud-vm/call', () => ({
  cloudRoute: (handler: (call: unknown, url: URL) => Response | Promise<Response>) => async (event: { url: URL }) => handler({}, event.url)
}));

import { GET } from './+server';

const get = (query: string) => GET({ url: new URL(`https://oh.feega.app/api/cloud/template?${query}`) } as never);

describe('GET /api/cloud/template', () => {
  it('answers the files of the chosen template, plugin wired', async () => {
    const response = await get('stack=react-vite&template=landing&name=Shop');
    const { files } = await response.json();

    expect(response.status).toBe(200);
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['package.json', 'src/App.tsx']));
    expect(files['vite.config.ts']).toContain('feegaSource');
    expect(files['src/App.tsx']).not.toContain('<h1>Shop</h1>');
  });

  it('refuses an unknown stack', async () => {
    expect((await get('stack=rails&template=landing&name=Shop')).status).toBe(400);
  });
});
