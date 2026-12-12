import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRIDGE_READY, CHECK, CHECKED, CHECK_LINKS, LINKS, LINKS_CHECKED } from '../messages';
import { bridgeRules, LIMITS, type CheckReport } from './site-issues';
import { siteChecksState } from './site-checks.svelte';
import { ASK_DELAY_MS, HEARD, Look, siteDriver } from './site-driver';

const win = {} as Window;
const owner = { key: '/::desktop', route: '/' };
const report = (links: CheckReport['links'] = []): CheckReport => ({ path: '/', viewport: { w: 1280, h: 800 }, errors: [], links, overflow: { page: null, elements: [] }, clipped: [] });

function setup() {
  const checks = siteChecksState();
  const post = vi.fn();
  const settled = vi.fn();
  const driver = siteDriver({ checks, post, settled });

  return { checks, post, settled, driver };
}

describe('siteDriver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('asks a page for its report a moment after the page is ready', () => {
    const { driver, post } = setup();
    driver.heard(win, { type: BRIDGE_READY }, owner);

    expect(post).not.toHaveBeenCalled();

    vi.advanceTimersByTime(ASK_DELAY_MS);

    expect(post).toHaveBeenCalledWith(win, { type: CHECK, rules: bridgeRules() });
  });

  it('asks once for a burst of changes, and again when the links change', () => {
    const { driver, post } = setup();
    driver.heard(win, { type: BRIDGE_READY }, owner);
    driver.heard(win, { type: LINKS, paths: ['/a'] }, owner);
    vi.advanceTimersByTime(ASK_DELAY_MS);
    driver.heard(win, { type: LINKS, paths: ['/a', '/b'] }, owner);
    vi.advanceTimersByTime(ASK_DELAY_MS);

    expect(post).toHaveBeenCalledTimes(2);
  });

  it('can ask a page to forget the errors it has seen so far', () => {
    const { driver, post } = setup();
    driver.ask(win, Look.Fresh);
    vi.advanceTimersByTime(ASK_DELAY_MS);

    expect(post).toHaveBeenCalledWith(win, { type: CHECK, rules: bridgeRules(), fresh: true });
  });

  it('listens to four messages only', () => {
    expect([...HEARD].sort()).toEqual([BRIDGE_READY, CHECKED, LINKS, LINKS_CHECKED].sort());
  });

  it('keeps the report as the issues of the page', () => {
    const { driver, checks } = setup();
    driver.heard(win, { type: CHECKED, report: { ...report(), errors: [{ kind: 'exception', message: 'boom', count: 1, src: null }] } }, owner);

    expect(checks.problems([{ route: '/' } as never])[0].count).toBe(1);
  });

  it('asks the page for the status of the links it has not seen, in small batches of work', () => {
    const { driver, post } = setup();
    driver.heard(win, { type: CHECKED, report: report([{ path: '/a', src: null, text: 'a' }, { path: '/b', src: null, text: 'b' }]) }, owner);

    expect(post).toHaveBeenCalledWith(win, { type: CHECK_LINKS, paths: ['/a', '/b'], concurrency: LIMITS.linkConcurrency });
  });

  it('does not ask for a status twice, not even from the next report', () => {
    const { driver, post } = setup();
    const links = [{ path: '/a', src: null, text: 'a' }];
    driver.heard(win, { type: CHECKED, report: report(links) }, owner);
    driver.heard(win, { type: CHECKED, report: report(links) }, owner);

    expect(post.mock.calls.filter(([, message]) => message.type === CHECK_LINKS)).toHaveLength(1);
  });

  it('judges the links when the statuses come back', () => {
    const { driver, checks } = setup();
    driver.heard(win, { type: CHECKED, report: report([{ path: '/gone', src: 'src/Nav.tsx:1:1', text: 'Go' }]) }, { ...owner, key: '/pricing::desktop', route: '/pricing' });
    driver.heard(win, { type: LINKS_CHECKED, results: [{ path: '/gone', status: 404 }] }, owner);

    expect(checks.problems([{ route: '/pricing' } as never, { route: '/gone' } as never])[0].issues[0].message).toBe('Go goes to /gone: 404');
  });

  it('says a page is settled once its report is in and nothing waits for a status', () => {
    const { driver, settled } = setup();
    driver.heard(win, { type: CHECKED, report: report() }, owner);

    expect(settled).toHaveBeenCalledWith(win);
  });

  it('says it only when the statuses it asked for come back', () => {
    const { driver, settled } = setup();
    driver.heard(win, { type: CHECKED, report: report([{ path: '/a', src: null, text: 'a' }]) }, owner);

    expect(settled).not.toHaveBeenCalled();

    driver.heard(win, { type: LINKS_CHECKED, results: [{ path: '/a', status: 200 }] }, owner);

    expect(settled).toHaveBeenCalledWith(win);
  });

  it('ignores what it does not know', () => {
    const { driver, post, settled } = setup();
    driver.heard(win, { type: 'feega:tree' }, owner);
    vi.advanceTimersByTime(ASK_DELAY_MS);

    expect(post).not.toHaveBeenCalled();
    expect(settled).not.toHaveBeenCalled();
  });
});
