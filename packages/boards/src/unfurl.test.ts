import { describe, expect, it } from 'vitest';
import { readPage, unfurl, type Fetch } from './unfurl';

const html = `<html><head><title>Fallback &amp; co</title><meta property="og:title" content="Feega &amp; friends"><meta content="/pic.png" property="og:image"></head></html>`;

const page = (body: string, type: string): Awaited<ReturnType<Fetch>> => ({ ok: true, headers: { get: () => type }, text: async () => body, arrayBuffer: async () => new TextEncoder().encode(body).buffer as ArrayBuffer });

describe('link preview', () => {
  it('reads the title and the picture, whatever the attribute order', () => {
    expect(readPage(html, 'https://feega.app/x')).toEqual({ title: 'Feega & friends', image: 'https://feega.app/pic.png' });
  });

  it('falls back to the title tag', () => {
    expect(readPage('<title>Plain</title>', 'https://a.b').title).toBe('Plain');
  });

  it('embeds the picture and keeps the link when the page fails', async () => {
    const fetcher: Fetch = async (url) => (url.endsWith('pic.png') ? page('png', 'image/png') : page(html, 'text/html'));
    const link = { url: 'https://feega.app/x', title: '', domain: 'feega.app', image: '' };

    expect(await unfurl(fetcher, link)).toMatchObject({ title: 'Feega & friends', image: `data:image/png;base64,${Buffer.from('png').toString('base64')}` });
    expect(await unfurl(async () => Promise.reject(new Error('down')), link)).toEqual(link);
  });
});
