import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { checkReport, linkStatuses } from './site-check.js';

const RULES = { tolerance: 2, maxElements: 5, linkCap: 200 };

function pageOf(body: string) {
  const win = new JSDOM(`<!doctype html><body>${body}</body>`, { url: 'http://localhost:5173/blog' }).window as unknown as Window;
  Object.defineProperty(win, 'innerWidth', { value: 390 });
  Object.defineProperty(win, 'innerHeight', { value: 844 });
  Object.defineProperty(win.document.documentElement, 'scrollWidth', { value: 390 });

  return win;
}

describe('checkReport', () => {
  it('describes the page where it stands', () => {
    const win = pageOf('<a href="/pricing" data-feega-src="src/Nav.tsx:2:1">Pricing</a>');
    const errors = [{ kind: 'console', message: 'boom', count: 1, src: null }];

    expect(checkReport(win, RULES, errors)).toEqual({
      path: '/blog',
      viewport: { w: 390, h: 844 },
      errors,
      links: [{ path: '/pricing', src: 'src/Nav.tsx:2:1', text: 'Pricing' }],
      overflow: { page: null, elements: [] },
      clipped: [],
      design: { titles: [], crowded: [], fonts: [], sizes: [], slop: [], noAlt: [], smallTargets: [], viewportTied: [], roles: {} },
      boxes: {}
    });
  });
});

describe('linkStatuses', () => {
  const answer = (table: Record<string, number>) =>
    vi.fn(async (url: string, init?: { method?: string }) => {
      if (url === '/boom') {
        throw new TypeError('Failed to fetch');
      }
      return { status: init?.method === 'HEAD' && table[url] === 404 ? 404 : (table[url] ?? 200) };
    });

  it('asks each path once and says what came back', async () => {
    const fetchFn = answer({ '/a': 200, '/gone': 404 });

    expect(await linkStatuses(['/a', '/gone', '/a'], { fetchFn, concurrency: 2 })).toEqual([
      { path: '/a', status: 200 },
      { path: '/gone', status: 404 }
    ]);
  });

  it('confirms a failing HEAD with a GET before it calls the link broken', async () => {
    const fetchFn = vi.fn(async (_url: string, init?: { method?: string }) => ({ status: init?.method === 'HEAD' ? 404 : 200 }));

    expect(await linkStatuses(['/page'], { fetchFn, concurrency: 1 })).toEqual([{ path: '/page', status: 200 }]);
    expect(fetchFn.mock.calls.map((call) => call[1]?.method)).toEqual(['HEAD', 'GET']);
  });

  it('says null for a path that cannot be reached', async () => {
    expect(await linkStatuses(['/boom'], { fetchFn: answer({}), concurrency: 1 })).toEqual([{ path: '/boom', status: null }]);
  });

  it('never runs more requests at once than allowed', async () => {
    let running = 0;
    let peak = 0;
    const fetchFn = async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running -= 1;

      return { status: 200 };
    };
    await linkStatuses(['/1', '/2', '/3', '/4', '/5'], { fetchFn, concurrency: 2 });

    expect(peak).toBe(2);
  });
});
