import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NO_PLAYWRIGHT, loadPlaywright } from './browser';
import { runCheck } from './command';
import { Screen } from './run';

const emptyReport = (w: number) => ({ path: '/', viewport: { w, h: 800 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [] });

describe('npx feega check', () => {
  it('tells how to install playwright when it is missing', async () => {
    await expect(loadPlaywright('/w', () => Promise.reject(new Error('nope')))).rejects.toThrow(NO_PLAYWRIGHT);
  });

  it('writes the report file and closes the browser', async () => {
    const out = join(mkdtempSync(join(tmpdir(), 'feega-check-')), 'report.json');
    const lines: string[] = [];
    let closed = false;

    const code = await runCheck({
      url: 'http://x.test',
      routes: ['/'],
      out,
      say: (line) => lines.push(line),
      open: async () => ({ probe: { look: async (_url, screen) => emptyReport(screen === Screen.Phone ? 390 : 1280) }, close: async () => void (closed = true) }),
      statuses: async () => []
    });

    expect(code).toBe(0);
    expect(closed).toBe(true);
    expect(JSON.parse(readFileSync(out, 'utf8'))).toMatchObject([{ route: '/', count: 0 }]);
    expect(lines.join('\n')).toContain('0 problems');
  });

  it('says the reason and fails when the browser cannot open', async () => {
    const lines: string[] = [];

    const code = await runCheck({ url: 'http://x.test', routes: [], out: 'r.json', say: (line) => lines.push(line), open: () => Promise.reject(new Error(NO_PLAYWRIGHT)), statuses: async () => [] });

    expect(code).toBe(1);
    expect(lines).toEqual([`feega: ${NO_PLAYWRIGHT}`]);
  });
});
