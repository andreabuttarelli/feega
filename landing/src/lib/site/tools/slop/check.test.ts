import { describe, expect, it } from 'vitest';
import { analyze, runCheck, MAX_STYLESHEETS } from './check';
import { CheckError, Refusal, type Resolver } from './guard';
import type { Fetcher, RawResponse } from './fetch';

const PUBLIC = '93.184.216.34';
const resolve: Resolver = async (host) => (host.startsWith('private') ? ['10.0.0.9'] : [PUBLIC]);

const html = (body: string, head = ''): RawResponse => ({ status: 200, headers: { 'content-type': 'text/html' }, body: `<html><head>${head}</head><body>${body}</body></html>` });
const css = (body: string): RawResponse => ({ status: 200, headers: { 'content-type': 'text/css' }, body });

const SLOP_BODY = `
  <section class="text-center">
    <span class="rounded-full px-3 py-1">New: AI is here</span>
    <h1>Unlock Seamless Workflows With Smart Tools</h1>
    <p>It's not a tool. It's a system — and it's robust, seamless and effortless.</p>
    <p>Elevate your team and delve into what is possible — today.</p>
    <a class="btn">Get Started →</a><a class="btn">Learn more →</a><p>✨ Powered by AI</p>
    <div class="grid"><div><svg></svg><h3>Fast</h3><p>Quick</p></div><div><svg></svg><h3>Safe</h3><p>Secure</p></div><div><svg></svg><h3>Smart</h3><p>Clever</p></div></div>
  </section>`;
const SLOP_CSS = '.hero{background:linear-gradient(135deg,#6366f1,#8b5cf6)} body{font-family:Inter,sans-serif}';

const serving = (routes: Record<string, RawResponse>) => {
  const calls: string[] = [];
  const fetcher: Fetcher = async (url) => {
    calls.push(url.href);
    return routes[url.href] ?? { status: 404, headers: {}, body: '' };
  };

  return { fetcher, calls };
};

describe('analysing a page', () => {
  it('finds nothing on plain human copy', () => {
    const hits = analyze('<h1>Edit your app in place</h1><p>Click an element. Change it. The change lands in your code.</p>', []);

    expect(hits).toEqual([]);
  });

  it('finds copy and visual tells together', () => {
    const ids = analyze(SLOP_BODY, [SLOP_CSS]).map((h) => h.id);

    expect(ids).toEqual(expect.arrayContaining(['em-dash', 'stock-words', 'not-x-but-y', 'purple-gradient', 'overused-font', 'decor-arrows', 'pill-badge-hero', 'generic-ctas']));
  });
});

describe('checking a url', () => {
  const home = 'https://shop.test/';

  it('fetches the page and its stylesheet, then scores', async () => {
    const { fetcher, calls } = serving({
      [home]: html(SLOP_BODY, '<link rel="stylesheet" href="/app.css">'),
      'https://shop.test/app.css': css(SLOP_CSS)
    });
    const report = await runCheck('shop.test', { fetcher, resolve });

    expect(calls).toEqual([home, 'https://shop.test/app.css']);
    expect(report.finalUrl).toBe(home);
    expect(report.score).toBeGreaterThan(60);
    expect(report.band.label).toMatch(/AI-made|slop/);
    expect(report.groups.map((g) => g.group)).toEqual(['copy', 'visual', 'design system']);
    expect(report.findings.every((f) => f.why && f.fix && f.sources.length)).toBe(true);
    expect(report.stats).toMatchObject({ stylesheets: 1, skipped: 0 });
  });

  it('scores a clean page low', async () => {
    const { fetcher } = serving({ [home]: html('<h1>Edit your app in place</h1><p>Click an element. Change it. The change lands in your code.</p>'.repeat(3)) });
    const report = await runCheck(home, { fetcher, resolve });

    expect(report.score).toBe(0);
    expect(report.findings).toEqual([]);
  });

  it('reads at most the first ten stylesheets', async () => {
    const links = Array.from({ length: 14 }, (_, i) => `<link rel="stylesheet" href="/s${i}.css">`).join('');
    const routes: Record<string, RawResponse> = { [home]: html('<p>text text text</p>', links) };
    for (let i = 0; i < 14; i++) {
      routes[`https://shop.test/s${i}.css`] = css('a{color:red}');
    }
    const { fetcher, calls } = serving(routes);

    await runCheck(home, { fetcher, resolve });

    expect(MAX_STYLESHEETS).toBe(10);
    expect(calls.filter((c) => c.endsWith('.css'))).toHaveLength(10);
  });

  it('skips a stylesheet it cannot read and says so', async () => {
    const { fetcher } = serving({ [home]: html('<p>some text here</p>', '<link rel="stylesheet" href="/missing.css">') });
    const report = await runCheck(home, { fetcher, resolve });

    expect(report.stats).toMatchObject({ stylesheets: 0, skipped: 1 });
    expect(report.notes.join(' ')).toMatch(/1 stylesheet/);
  });

  it('never requests a stylesheet that points at a private host', async () => {
    const { fetcher, calls } = serving({ [home]: html('<p>some text here</p>', '<link rel="stylesheet" href="http://private.test/x.css"><link rel="stylesheet" href="http://169.254.169.254/x.css">') });
    const report = await runCheck(home, { fetcher, resolve });

    expect(calls).toEqual([home]);
    expect(report.stats.skipped).toBe(2);
  });

  it('reads stylesheets from other public hosts too', async () => {
    const { fetcher, calls } = serving({ [home]: html('<p>some text here</p>', '<link rel="stylesheet" href="https://cdn.test/a.css">'), 'https://cdn.test/a.css': css('a{color:red}') });

    await runCheck(home, { fetcher, resolve });

    expect(calls).toContain('https://cdn.test/a.css');
  });

  it('warns when the page builds its content in the browser', async () => {
    const { fetcher } = serving({ [home]: html('<div id="root"></div><script src="/app.js"></script>') });
    const report = await runCheck(home, { fetcher, resolve });

    expect(report.notes.join(' ')).toMatch(/in the browser/);
  });

  it('refuses a private start without a single request', async () => {
    const { fetcher, calls } = serving({});

    await expect(runCheck('http://private.test/', { fetcher, resolve })).rejects.toMatchObject({ refusal: Refusal.PrivateAddress });
    await expect(runCheck('http://127.0.0.1/', { fetcher, resolve })).rejects.toBeInstanceOf(CheckError);
    expect(calls).toEqual([]);
  });

  it('refuses a public page that redirects inside', async () => {
    const { fetcher, calls } = serving({ [home]: { status: 302, headers: { location: 'http://10.0.0.1/' }, body: '' } });

    await expect(runCheck(home, { fetcher, resolve })).rejects.toMatchObject({ refusal: Refusal.PrivateAddress });
    expect(calls).toEqual([home]);
  });

  it('resolves relative stylesheet links against the final url', async () => {
    const { fetcher, calls } = serving({
      'https://old.test/': { status: 301, headers: { location: 'https://new.test/dir/page' }, body: '' },
      'https://new.test/dir/page': html('<p>some text here</p>', '<link rel="stylesheet" href="../app.css">'),
      'https://new.test/app.css': css('a{color:red}')
    });

    await runCheck('https://old.test/', { fetcher, resolve });

    expect(calls).toContain('https://new.test/app.css');
  });
});
