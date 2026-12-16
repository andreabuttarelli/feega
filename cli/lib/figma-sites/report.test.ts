import { describe, expect, it } from 'vitest';
import { Verdict, summaryLines, verdictOf, type ImportReport } from './report';
import { Via } from './routes';
import { Screen } from './ports';
import type { Verification } from './verify';

const clean: Verification = {
  fidelity: [
    { route: '/', screen: Screen.Desktop, ssim: 0.9991, compare: '.feega-import/compare/home-1440.png' },
    { route: '/', screen: Screen.Phone, ssim: 0.9812, compare: '.feega-import/compare/home-390.png' }
  ],
  network: [{ route: '/', screen: Screen.Desktop, audit: { requests: 40, external: [], missing: [] } }],
  images: {}
};

const report = (verification: Verification | null): ImportReport => ({
  source: 'https://site.figma.site',
  dir: '/work/site',
  found: [
    { url: 'https://site.figma.site/', via: Via.Start },
    { url: 'https://site.figma.site/lost', via: Via.Bundle }
  ],
  migrated: ['https://site.figma.site/'],
  unreachable: [{ url: 'https://site.figma.site/lost', why: 'HTTP 404' }],
  assets: 12,
  bytes: 3_145_728,
  verification
});

describe('verdictOf', () => {
  it('passes when every page is close to the original and nothing leaves the machine', () => {
    expect(verdictOf(report(clean))).toBe(Verdict.Passed);
  });

  it('fails below the similarity threshold', () => {
    const low = { ...clean, fidelity: [{ ...clean.fidelity[0], ssim: 0.8 }] };

    expect(verdictOf(report(low))).toBe(Verdict.Failed);
  });

  it('passes when the page matches and only lazy requests go to other hosts', () => {
    const lazy = { ...clean, network: [{ ...clean.network[0], audit: { requests: 3, external: ['GET https://framerusercontent.com/x.framercms'], missing: [] } }] };

    expect(verdictOf(report(lazy))).toBe(Verdict.Passed);
  });

  it('fails when the page differs and also asks another host for something', () => {
    const leaky = { ...clean, fidelity: [{ ...clean.fidelity[0], ssim: 0.8 }], network: [{ ...clean.network[0], audit: { requests: 3, external: ['GET https://cdn.figma.com/x.js'], missing: [] } }] };

    expect(verdictOf(report(leaky))).toBe(Verdict.Failed);
  });

  it('fails when a local file is missing', () => {
    const gap = { ...clean, network: [{ ...clean.network[0], audit: { requests: 3, external: [], missing: ['404 http://localhost/a.png'] } }] };

    expect(verdictOf(report(gap))).toBe(Verdict.Failed);
  });

  it('is unchecked when verification did not run', () => {
    expect(verdictOf(report(null))).toBe(Verdict.Unchecked);
  });
});

describe('summaryLines', () => {
  it('counts routes and names the unreachable ones', () => {
    const text = summaryLines(report(clean)).join('\n');

    expect(text).toContain('routes: 2 found, 1 migrated, 1 unreachable');
    expect(text).toContain('https://site.figma.site/lost (HTTP 404)');
  });

  it('prints each score with the side-by-side image path', () => {
    const text = summaryLines(report(clean)).join('\n');

    expect(text).toContain('/ at 1440: 0.9991 /work/site/.feega-import/compare/home-1440.png');
    expect(text).toContain('/ at 390: 0.9812');
  });

  it('reports zero external requests when there are none', () => {
    expect(summaryLines(report(clean)).join('\n')).toContain('network: 0 requests to other hosts at load and scroll, at 1440 and 390');
  });

  it('lists the external requests when there are some', () => {
    const leaky = { ...clean, network: [{ ...clean.network[0], audit: { requests: 3, external: ['GET https://cdn.figma.com/x.js'], missing: [] } }] };

    expect(summaryLines(report(leaky)).join('\n')).toContain('GET https://cdn.figma.com/x.js');
  });

  it('warns once per host with the count of files still loaded at runtime', () => {
    const external = ['GET https://framerusercontent.com/a.js', 'GET https://framerusercontent.com/b.js', 'GET https://framer.com/m/i.js'];
    const lazy = { ...clean, network: [{ ...clean.network[0], audit: { requests: 3, external, missing: [] } }] };

    const lines = summaryLines(report(lazy));

    expect(lines).toContain('warning: still loads 2 files from framerusercontent.com at runtime');
    expect(lines).toContain('warning: still loads 1 file from framer.com at runtime');
  });

  it('says the check was skipped', () => {
    expect(summaryLines(report(null)).join('\n')).toContain('verification: skipped');
  });

  it('ends with the verdict, loud when it failed', () => {
    const low = { ...clean, fidelity: [{ ...clean.fidelity[0], ssim: 0.8 }] };

    expect(summaryLines(report(low)).at(-1)).toMatch(/^FAILED/);
    expect(summaryLines(report(clean)).at(-1)).toMatch(/^OK/);
  });
});
