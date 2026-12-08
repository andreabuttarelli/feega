import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret' }));

import { signPreview } from '$lib/server/site-edit/preview-token';
import { GET } from './+server';
import { GET as runtime } from '../runtime.js/+server';

const page = (token: string) => GET({ url: new URL(`https://oh.feega.app/studio/preview?t=${token}`) } as never);

describe('GET /studio/preview', () => {
  it('serves the live page sandboxed, with the real site as base and the overlay runtime', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html><head></head><body><h1>Hi</h1></body></html>', { headers: { 'content-type': 'text/html' } }));

    const reply = await page(signPreview({ origin: 'https://cliente.com', route: '/about' }, 'secret'));
    const body = await reply.text();

    expect(reply.status).toBe(200);
    expect(reply.headers.get('content-security-policy')).toContain('sandbox allow-scripts');
    expect(body).toContain('<base href="https://cliente.com/about">');
    expect(body).toContain('src="https://oh.feega.app/studio/runtime.js"');
    vi.unstubAllGlobals();
  });

  it('refuses a token that was not signed by us', async () => {
    expect((await page('x.y')).status).toBe(403);
  });

  it('says so when the site cannot be read', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 500 }));

    expect((await page(signPreview({ origin: 'https://cliente.com', route: '/' }, 'secret'))).status).toBe(503);
    vi.unstubAllGlobals();
  });
});

describe('GET /studio/runtime.js', () => {
  it('serves the bundled overlay', async () => {
    const reply = await runtime({} as never);

    expect(reply.headers.get('content-type')).toContain('javascript');
    expect(await reply.text()).toContain('feega-site-overlay');
  });
});
