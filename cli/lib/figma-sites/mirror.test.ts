import { describe, expect, it } from 'vitest';
import { assetCandidates, completeAssets, mirror } from './mirror';
import { KEEP_TEXT_URL } from './keep-text';
import type { Asset } from './ports';

const ORIGIN = 'https://site.figma.site';
const HOSTS = new Set(['site.figma.site', 'cdn.example.com']);

const text = (body: string, contentType: string): Asset => ({ body: Buffer.from(body), contentType });

describe('assetCandidates', () => {
  it('finds asset urls on hosts the page already talks to, in every spelling', () => {
    const source = `url(https://cdn.example.com/f.woff2) "https:\\/\\/cdn.example.com\\/g.png" https://other.com/h.png src="/_assets/a.svg?x=1" "//cdn.example.com/i.jpg"`;

    const found = [...assetCandidates(source, `${ORIGIN}/`, HOSTS)].sort();

    expect(found).toEqual(['https://cdn.example.com/f.woff2', 'https://cdn.example.com/g.png', 'https://cdn.example.com/i.jpg', `${ORIGIN}/_assets/a.svg`]);
  });
});

describe('completeAssets', () => {
  it('fetches an asset a downloaded file points to, and the ones that file points to', async () => {
    const assets = new Map<string, Asset>([[`${ORIGIN}/app.css`, text('a{background:url(/_assets/a.png)}', 'text/css')]]);
    const wanted: string[] = [];
    const get = async (url: string): Promise<Asset | null> => {
      wanted.push(url);

      return url.endsWith('a.png') ? text('@font-face{src:url("/f.woff2")}', 'text/css') : text('font', 'font/woff2');
    };

    await completeAssets(assets, [], get);

    expect(wanted).toEqual([`${ORIGIN}/_assets/a.png`, `${ORIGIN}/f.woff2`]);
    expect([...assets.keys()]).toContain(`${ORIGIN}/f.woff2`);
  });

  it('skips what it already has and what does not answer', async () => {
    const assets = new Map<string, Asset>([[`${ORIGIN}/a.css`, text('x{background:url(/a.png)} y{background:url(/b.png)}', 'text/css')], [`${ORIGIN}/a.png`, text('png', 'image/png')]]);

    await completeAssets(assets, [], async () => null);

    expect([...assets.keys()]).toEqual([`${ORIGIN}/a.css`, `${ORIGIN}/a.png`]);
  });
});

describe('mirror', () => {
  const assets = new Map<string, Asset>([
    [`${ORIGIN}/_assets/a.png`, { body: Buffer.from([1, 2, 3]), contentType: 'image/png' }],
    ['https://cdn.example.com/lib/x.js', text('console.log("hi")', 'text/javascript')],
    [`${ORIGIN}/app.css`, text('a{background:url(https://site.figma.site/_assets/a.png)}', 'text/css')]
  ]);
  const doc = { url: `${ORIGIN}/about`, route: '/about', html: '<body><p data-feega-i="0" data-feega-h="x">a {b}</p><img src="https://site.figma.site/_assets/a.png" integrity="sha384-z"><script src="https://cdn.example.com/lib/x.js"></script></body>' };

  const files = mirror({ origin: ORIGIN, docs: [doc], found: [], unreachable: [] }, assets);

  it('stores binary files as they came and rewrites text files', () => {
    expect(files['public/_assets/a.png']).toEqual(Buffer.from([1, 2, 3]));
    expect(files['public/app.css']).toBe('a{background:url(/_assets/a.png)}');
    expect(Object.keys(files)).toContain('public/_ext/cdn.example.com/lib/x.js');
  });

  it('writes each page as an Astro page that loads only local files, and keeps its text', () => {
    const page = files['src/pages/about.astro'] as string;

    expect(page).toContain('<img src="/_assets/a.png">');
    expect(page).toContain('src="/_ext/cdn.example.com/lib/x.js"');
    expect(page).toContain('a &#123;b&#125;');
    expect(page).toContain(`<script is:inline src="${KEEP_TEXT_URL}"></script></body>`);
  });
});

describe('mirror of one image served in several sizes', () => {
  const FULL = Buffer.alloc(900, 1);
  const THUMB = Buffer.alloc(30, 2);
  const crawled = { origin: ORIGIN, docs: [], found: [], unreachable: [] };

  it('keeps the full image when a smaller ?w= variant was captured after it', () => {
    const assets = new Map<string, Asset>([
      [`${ORIGIN}/_assets/v11/p.png`, { body: FULL, contentType: 'image/png' }],
      [`${ORIGIN}/_assets/v11/p.png?w=512`, { body: THUMB, contentType: 'image/png' }]
    ]);

    expect(mirror(crawled, assets)['public/_assets/v11/p.png']).toEqual(FULL);
  });

  it('keeps the largest variant when the bare url was never captured', () => {
    const assets = new Map<string, Asset>([
      [`${ORIGIN}/_assets/v11/p.png?h=821`, { body: FULL, contentType: 'image/png' }],
      [`${ORIGIN}/_assets/v11/p.png?w=512`, { body: THUMB, contentType: 'image/png' }]
    ]);

    expect(mirror(crawled, assets)['public/_assets/v11/p.png']).toEqual(FULL);
  });
});
