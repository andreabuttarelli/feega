import { describe, expect, it } from 'vitest';
import { IssueKind, type CheckReport } from '../../../inspect/src/webview/site-issues';
import { Screen, checkSite, type Probe } from './run';

const report = (w: number, over: Partial<CheckReport> = {}): CheckReport => ({
  path: '/',
  viewport: { w, h: 800 },
  errors: [],
  links: [],
  overflow: { page: null, elements: [] },
  clipped: [],
  ...over
});

const fake = (reports: Record<string, Partial<CheckReport>>): Probe => ({
  look: async (url, screen) => report(screen === Screen.Desktop ? 1280 : 390, reports[new URL(url).pathname])
});

const run = (probe: Probe, routes: string[], statuses: Record<string, number | null> = {}) =>
  checkSite({ base: 'http://x.test', routes, probe, statuses: async (paths) => paths.map((path) => ({ path, status: statuses[path] ?? 200 })) });

describe('checking a site', () => {
  it('finds the links of the home page when no route is given', async () => {
    const probe = fake({ '/': { links: [{ path: '/a', src: null, text: 'A' }] } });

    const pages = await run(probe, []);

    expect(pages.map((page) => page.route)).toEqual(['/', '/a']);
  });

  it('turns a broken link into a problem on its page', async () => {
    const probe = fake({ '/': { links: [{ path: '/gone', src: 's.tsx:1:1', text: 'Gone' }] } });

    const [home] = await run(probe, ['/'], { '/gone': 404 });

    expect(home.issues.map((issue) => issue.kind)).toEqual([IssueKind.LinkBroken]);
  });

  it('keeps the phone overflow and merges both screens into one page', async () => {
    const wide = { overflow: { page: { scrollWidth: 600, width: 390 }, elements: [] } };
    const probe: Probe = { look: async (_url, screen) => report(screen === Screen.Desktop ? 1280 : 390, screen === Screen.Phone ? wide : {}) };

    const pages = await run(probe, ['/']);

    expect(pages).toHaveLength(1);
    expect(pages[0].issues.map((issue) => issue.kind)).toEqual([IssueKind.PageOverflow]);
    expect(pages[0]).toMatchObject({ route: '/', path: '/', checked: true, changed: false, count: 1 });
  });

  it('reports a page without problems as empty', async () => {
    const [home] = await run(fake({}), ['/']);

    expect(home).toMatchObject({ count: 0, worst: null });
  });
});
