import { describe, expect, it } from 'vitest';
import { waitForPage, type PagePorts, type Sheet } from './route-answers';

const NOT_FOUND = 404;
const OK = 200;
const BROKEN = 500;
const CALM_MS = 1000;

type Answer = { status: number; html?: string } | Error;

const withSheet = (href: string) => `<html><head><link href="${href}" rel="stylesheet"></head><body></body></html>`;

function server({ pages, sheets = {} }: { pages: Answer[]; sheets?: Record<string, Sheet[]> }) {
  const asked: string[] = [];
  const pauses: number[] = [];
  const sheetCalls: Record<string, number> = {};
  const ports: PagePorts = {
    page: async (route) => {
      asked.push(route);
      const next = pages[Math.min(asked.length - 1, pages.length - 1)]!;
      if (next instanceof Error) {
        throw next;
      }

      return { status: next.status, html: next.html ?? '<html></html>' };
    },
    sheet: async (href) => {
      const calls = (sheetCalls[href] = (sheetCalls[href] ?? 0) + 1);
      const list = sheets[href] ?? [{ status: OK, size: 10 }];

      return list[Math.min(calls - 1, list.length - 1)]!;
    },
    pause: async (ms) => void pauses.push(ms)
  };

  return { asked, pauses, ports };
}

describe('waiting for a page to be ready to look at', () => {
  it('is ready when the route answers and stays answering for a calm second', async () => {
    const { asked, pauses, ports } = server({ pages: [{ status: OK }] });

    expect(await waitForPage('/home', ports)).toBe(true);
    expect(asked).toEqual(['/home', '/home']);
    expect(pauses).toEqual([CALM_MS]);
  });

  it('keeps asking while the dev server still says 404 for a route it has not seen yet', async () => {
    const { asked, ports } = server({ pages: [{ status: NOT_FOUND }, { status: NOT_FOUND }, { status: OK }] });

    expect(await waitForPage('/home', ports)).toBe(true);
    expect(asked.length).toBeGreaterThanOrEqual(3);
  });

  it('counts a page that fails to compile as answering, so the frame shows the real error', async () => {
    const { ports } = server({ pages: [{ status: NOT_FOUND }, { status: BROKEN }] });

    expect(await waitForPage('/home', ports)).toBe(true);
  });

  it('retries when the server is briefly unreachable while it restarts', async () => {
    const { ports } = server({ pages: [new Error('ECONNREFUSED'), { status: OK }] });

    expect(await waitForPage('/home', ports)).toBe(true);
  });

  it('waits until the stylesheet the page links answers with something in it', async () => {
    const href = '/src/routes/home/page.css';
    const { ports } = server({ pages: [{ status: OK, html: withSheet(href) }], sheets: { [href]: [{ status: NOT_FOUND, size: 0 }, { status: OK, size: 0 }, { status: OK, size: 120 }] } });

    expect(await waitForPage('/home', ports)).toBe(true);
  });

  it('is not ready while the server reloads right after the first good answer', async () => {
    const href = '/src/routes/home/page.css';
    const { asked, ports } = server({ pages: [{ status: OK, html: withSheet(href) }], sheets: { [href]: [{ status: OK, size: 120 }, { status: BROKEN, size: 0 }, { status: OK, size: 120 }] } });

    expect(await waitForPage('/home', ports)).toBe(true);
    expect(asked.length).toBeGreaterThanOrEqual(4);
  });

  it('gives up with false when the page never becomes ready', async () => {
    const { asked, ports } = server({ pages: [{ status: NOT_FOUND }] });

    expect(await waitForPage('/home', ports)).toBe(false);
    expect(asked.length).toBeGreaterThan(1);
  });
});
