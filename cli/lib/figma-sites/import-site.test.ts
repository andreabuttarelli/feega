import { describe, expect, it } from 'vitest';
import { Check, importSite, type ImportDeps } from './import-site';
import { Screen, type Asset, type Audit, type Crawler, type Files, type Judge } from './ports';
import { Verdict } from './report';
import type { Luma } from './ssim';

const ORIGIN = 'https://site.figma.site';
const LOCAL = 'http://localhost:9999';

const stripes: Luma = { width: 16, height: 16, pixels: Uint8Array.from({ length: 256 }, (_, i) => ((i % 16) % 4 < 2 ? 0 : 255)) };
const blank: Luma = { width: 16, height: 16, pixels: new Uint8Array(256).fill(128) };

const crawler: Crawler = {
  visit: async (url) => ({ ok: true, page: { status: 200, finalUrl: url, served: '<html><body><p>hi</p></body></html>', rendered: '', text: 'hi', links: [] } }),
  menuLinks: async () => [],
  get: async (url) => (url.endsWith('/_cms/a.json') ? null : { body: Buffer.from('x'), contentType: 'text/plain' }),
  captured: () => new Map<string, Asset>([[`${ORIGIN}/a.png`, { body: Buffer.from([1]), contentType: 'image/png' }]])
};

const judgeOf = (mirrored: Luma, audit: Audit): Judge => ({
  shoot: async (url) => Buffer.from(url),
  lumaOf: async (png) => (png.toString().startsWith(LOCAL) ? mirrored : stripes),
  sideBySide: async () => Buffer.from('side by side'),
  audit: async () => audit
});

const CLEAN: Audit = { requests: 5, external: [], missing: [] };

function setup(overrides: Partial<ImportDeps> = {}) {
  const written: Record<string, Files> = {};
  const calls: string[] = [];
  const deps: ImportDeps = {
    crawler,
    judge: judgeOf(stripes, CLEAN),
    builder: { install: async () => void calls.push('install'), build: async () => void calls.push('build') },
    sink: { occupied: async () => false, write: async (dir, files) => void (written[dir] = { ...written[dir], ...files }) },
    serve: async () => ({ baseUrl: LOCAL, close: async () => void calls.push('close') }),
    pause: async () => undefined,
    say: () => undefined,
    ...overrides
  };

  return { deps, written, calls };
}

const request = { url: `${ORIGIN}/`, dir: '/work/site', limit: 10, check: Check.Run };

describe('importSite', () => {
  it('writes the project, builds it, checks it and passes', async () => {
    const { deps, written, calls } = setup();

    const outcome = await importSite(request, deps);

    expect(Object.keys(written['/work/site'])).toEqual(expect.arrayContaining(['package.json', 'src/pages/index.astro', 'public/a.png', 'README.md', '.feega-import/report.json']));
    expect(calls).toEqual(['install', 'build', 'close']);
    expect(outcome.verdict).toBe(Verdict.Passed);
    expect(Object.keys(written['/work/site']).some((file) => file.startsWith('.feega-import/compare/home-1440'))).toBe(true);
  });

  it('fails loudly below the threshold and still keeps the output', async () => {
    const { deps, written } = setup({ judge: judgeOf(blank, CLEAN) });

    const outcome = await importSite(request, deps);

    expect(outcome.verdict).toBe(Verdict.Failed);
    expect(outcome.lines.at(-1)).toMatch(/^FAILED/);
    expect(written['/work/site']['src/pages/index.astro']).toBeTruthy();
  });

  it('ignores a missing file the original answers 404 too', async () => {
    const gap: Audit = { requests: 5, external: [], missing: [`404 ${LOCAL}/_cms/a.json`] };
    const { deps } = setup({ judge: judgeOf(stripes, gap), crawler });

    expect((await importSite(request, deps)).verdict).toBe(Verdict.Passed);
  });

  it('fails when the built site lacks a file the original serves', async () => {
    const gap: Audit = { requests: 5, external: [], missing: [`404 ${LOCAL}/b.png`] };
    const { deps } = setup({ judge: judgeOf(stripes, gap) });

    expect((await importSite(request, deps)).verdict).toBe(Verdict.Failed);
  });

  it('passes when the built site lazily asks another host for a file', async () => {
    const leaky: Audit = { requests: 5, external: ['GET https://cdn.figma.com/x.js'], missing: [] };
    const { deps } = setup({ judge: judgeOf(stripes, leaky) });

    expect((await importSite(request, deps)).verdict).toBe(Verdict.Passed);
  });

  it('skips the build and the checks when asked', async () => {
    const { deps, calls } = setup();

    const outcome = await importSite({ ...request, check: Check.Skip }, deps);

    expect(calls).toEqual([]);
    expect(outcome.verdict).toBe(Verdict.Unchecked);
  });

  it('refuses a folder that already has files', async () => {
    const { deps, written } = setup({ sink: { occupied: async () => true, write: async () => undefined } });

    await expect(importSite(request, deps)).rejects.toThrow('/work/site already has files');
    expect(written).toEqual({});
  });

  it('says so when no page could be captured', async () => {
    const { deps } = setup({ crawler: { ...crawler, visit: async () => ({ ok: false, why: 'navigation failed' }) } });

    await expect(importSite(request, deps)).rejects.toThrow('No page of https://site.figma.site/ could be captured');
  });

  it('closes the server even when the check throws', async () => {
    const { deps, calls } = setup({ judge: { ...judgeOf(stripes, CLEAN), shoot: async () => Promise.reject(new Error('browser died')) } });

    await expect(importSite(request, deps)).rejects.toThrow('browser died');
    expect(calls).toContain('close');
  });

  it('uses the screens it checks at both widths', async () => {
    const { deps } = setup();

    const outcome = await importSite(request, deps);

    expect(outcome.report.verification?.fidelity.map((row) => row.screen)).toEqual([Screen.Desktop, Screen.Phone]);
  });
});
