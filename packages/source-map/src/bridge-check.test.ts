import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK, CHECKED, CHECK_LINKS, LINKS_CHECKED, installBridge } from './bridge.js';
import { REST } from './rest.js';

const RULES = { tolerance: 2, maxElements: 5, linkCap: 200 };

function bridged(body: string) {
  const win = new JSDOM(`<!doctype html><body>${body}</body>`, { url: 'http://localhost:5173/blog', pretendToBeVisual: true }).window as unknown as Window & Record<string, any>;
  win.fetch = vi.fn(async (url: string) => ({ status: url === '/gone' ? 404 : 200 })) as unknown as typeof win.fetch;
  win.setTimeout = globalThis.setTimeout as unknown as typeof win.setTimeout;
  const sent: Record<string, any>[] = [];
  installBridge(win, { emit: (message: Record<string, unknown>) => sent.push(message) });
  const send = (data: Record<string, unknown>) => win.dispatchEvent(new win.MessageEvent('message', { data }));
  const of = (type: string) => sent.filter((m) => m.type === type);

  return { win, send, of };
}

describe('the bridge answers a site check', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('with the report of the page', () => {
    const { send, of } = bridged('<a href="/pricing">Pricing</a>');
    send({ type: CHECK, rules: RULES });

    expect(of(CHECKED)).toHaveLength(1);
    expect(of(CHECKED)[0].report).toMatchObject({ path: '/blog', links: [{ path: '/pricing', text: 'Pricing' }], errors: [] });
  });

  it('again when an error shows up after the first answer, once per burst', () => {
    const { win, send, of } = bridged('<p>hi</p>');
    send({ type: CHECK, rules: RULES });
    win.console.error('first');
    win.console.error('second');
    vi.advanceTimersByTime(600);

    expect(of(CHECKED)).toHaveLength(2);
    expect(of(CHECKED)[1].report.errors.map((e: { message: string }) => e.message)).toEqual(['first', 'second']);
  });

  it('answers at once without the viewport check, which joins after two quiet seconds', () => {
    const { send, of } = bridged('<p>hi</p>');
    send({ type: CHECK, rules: RULES });

    expect(of(CHECKED)).toHaveLength(1);
    expect(of(CHECKED)[0].report.design.viewportTied).toEqual([]);

    vi.advanceTimersByTime(2100);

    expect(of(CHECKED)).toHaveLength(2);
  });

  it('holds the viewport check while the frame rests', () => {
    const { send, of } = bridged('<p>hi</p>');
    send({ type: CHECK, rules: RULES });
    send({ type: REST, on: true });
    vi.advanceTimersByTime(6000);

    expect(of(CHECKED)).toHaveLength(1);

    send({ type: REST, on: false });
    vi.advanceTimersByTime(2100);

    expect(of(CHECKED)).toHaveLength(2);
  });

  it('forgets the errors it saw when it is asked for a fresh look', () => {
    const { win, send, of } = bridged('<p>hi</p>');
    win.console.error('old');
    send({ type: CHECK, rules: RULES, fresh: true });
    win.console.error('new');
    send({ type: CHECK, rules: RULES });

    expect(of(CHECKED)[0].report.errors).toEqual([]);
    expect(of(CHECKED).at(-1)!.report.errors.map((e: { message: string }) => e.message)).toEqual(['new']);
  });

  it('says nothing about errors before it was asked', () => {
    const { win, of } = bridged('<p>hi</p>');
    win.console.error('early');
    vi.advanceTimersByTime(600);

    expect(of(CHECKED)).toEqual([]);
  });

  it('keeps the early errors for the first answer', () => {
    const { win, send, of } = bridged('<p>hi</p>');
    win.console.error('early');
    send({ type: CHECK, rules: RULES });

    expect(of(CHECKED)[0].report.errors).toHaveLength(1);
  });

  it('with the status of the links, without counting them as the page errors', async () => {
    vi.useRealTimers();
    const { send, of } = bridged('<p>hi</p>');
    send({ type: CHECK_LINKS, paths: ['/a', '/gone'], concurrency: 2 });
    await vi.waitFor(() => expect(of(LINKS_CHECKED)).toHaveLength(1));
    send({ type: CHECK, rules: RULES });

    expect(of(LINKS_CHECKED)[0].results).toEqual([
      { path: '/a', status: 200 },
      { path: '/gone', status: 404 }
    ]);
    expect(of(CHECKED)[0].report.errors).toEqual([]);
  });
});
