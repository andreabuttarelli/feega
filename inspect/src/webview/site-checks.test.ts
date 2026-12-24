import { describe, expect, it, vi } from 'vitest';
import { IssueKind, PageOrder } from './site-issues';
import type { CheckReport } from './site-issues';
import { ASKING_TTL_MS, siteChecksState } from './site-checks.svelte';

const row = (route: string) => ({ route, dynamic: false, current: false, examples: [] }) as never;
const report = (extra: Partial<CheckReport> = {}): CheckReport => ({ path: '/', viewport: { w: 1280, h: 800 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [], ...extra });
const phoneReport = (extra: Partial<CheckReport> = {}) => report({ viewport: { w: 390, h: 844 }, ...extra });
const crash = { kind: 'exception', message: 'boom', count: 1, src: null };

describe('siteChecksState', () => {
  it('shows no problems while an agent is building the page', () => {
    const checks = siteChecksState();
    checks.heard('/::phone', '/', phoneReport({ errors: [crash] }));
    checks.quiet = true;

    expect(checks.problems([row('/')])).toEqual([]);
    checks.quiet = false;

    expect(checks.problems([row('/')])[0].count).toBeGreaterThan(0);
  });

  it('keeps pages nobody has heard from out of the checked ones', () => {
    const checks = siteChecksState();

    expect(checks.problems([row('/')])).toEqual([{ route: '/', path: '/', issues: [], count: 0, worst: null, checked: false, changed: false }]);
  });

  it('counts a page that never answered the phone look as checked, so the report does not wait forever', () => {
    const checks = siteChecksState();
    checks.unanswered('/about');

    expect(checks.problems([row('/about')])[0].checked).toBe(true);
  });

  it('never lists the probe page that looks for a missing address', () => {
    const checks = siteChecksState();
    checks.heard('/feega-not-found::phone', '/feega-not-found', phoneReport({ path: '/feega-not-found', errors: [crash] }));
    checks.heard('/blog/[slug]::phone', '/blog/[slug]', phoneReport({ path: '/blog/feega-not-found', errors: [crash] }));

    expect(checks.problems([row('/feega-not-found'), row('/blog/[slug]')]).map((p) => p.route)).toEqual(['/blog/[slug]']);
    expect(checks.problems([row('/blog/[slug]')])[0].count).toBe(0);
  });

  it('forgets that a page never answered once it is edited', () => {
    const checks = siteChecksState();
    checks.unanswered('/');
    checks.touched(['/']);

    expect(checks.problems([row('/')])[0].checked).toBe(false);
  });

  it('leaves out a dynamic page nobody can open yet', () => {
    const checks = siteChecksState();
    const dynamic = { route: '/blog/[slug]', dynamic: true, current: false, examples: [] } as never;
    const withExample = { route: '/docs/[id]', dynamic: true, current: false, examples: [{ path: '/docs/1' }] } as never;

    expect(checks.problems([dynamic, withExample]).map((p) => p.route)).toEqual(['/docs/[id]']);
  });

  it('turns what a card says into the issues of its page', () => {
    const checks = siteChecksState();
    checks.heard('/::phone', '/', phoneReport({ errors: [crash] }));

    expect(checks.problems([row('/')])[0]).toMatchObject({ checked: true, count: 1, issues: [{ kind: IssueKind.Exception }] });
  });

  it('counts a page as checked only once a phone-sized look is in', () => {
    const checks = siteChecksState();
    checks.heard('/::desktop', '/', report());

    expect(checks.problems([row('/')])[0].checked).toBe(false);
  });

  it('joins the desktop card and the phone card of one page, mobile only from the phone', () => {
    const checks = siteChecksState();
    const spill = { page: { scrollWidth: 700, width: 390 }, elements: [] };
    checks.heard('/::desktop', '/', report({ errors: [crash], overflow: { page: { scrollWidth: 1500, width: 1280 }, elements: [] } }));
    checks.heard('/::phone', '/', phoneReport({ errors: [crash], overflow: spill }));

    expect(checks.problems([row('/')])[0].issues.map((i) => i.kind)).toEqual([IssueKind.Exception, IssueKind.PageOverflow]);
  });

  it('replaces the last report of a card with the new one', () => {
    const checks = siteChecksState();
    checks.heard('/::desktop', '/', report({ errors: [crash] }));
    checks.heard('/::desktop', '/', report());

    expect(checks.problems([row('/')])[0].count).toBe(0);
  });

  it('judges links with the statuses it has, and asks for the ones it lacks', () => {
    const checks = siteChecksState();
    const links = [{ path: '/gone', src: 'src/Nav.tsx:1:1', text: 'Go' }, { path: '/', src: null, text: 'Home' }];
    checks.heard('/::desktop', '/', report({ links }));

    expect(checks.missing(report({ links }))).toEqual(['/gone', '/']);
    expect(checks.problems([row('/')])[0].issues).toEqual([]);

    checks.learned([{ path: '/gone', status: 404 }, { path: '/', status: 200 }]);

    expect(checks.missing(report({ links }))).toEqual([]);
    expect(checks.problems([row('/')])[0].issues.map((i) => i.kind)).toEqual([IssueKind.LinkBroken]);
  });

  it('does not ask twice for a path it is already asking about', () => {
    const checks = siteChecksState();
    const links = [{ path: '/a', src: null, text: 'a' }];

    checks.asked(checks.missing(report({ links })));

    expect(checks.missing(report({ links }))).toEqual([]);
  });

  it('asks again for a path whose answer never came', () => {
    vi.useFakeTimers();
    const checks = siteChecksState();
    const links = [{ path: '/a', src: null, text: 'a' }];
    checks.asked(['/a']);
    vi.advanceTimersByTime(ASKING_TTL_MS + 1);

    expect(checks.missing(report({ links }))).toEqual(['/a']);
    vi.useRealTimers();
  });

  it('marks the pages an edit touched, forgets what it knew of them and asks again for the bad statuses', () => {
    const checks = siteChecksState();
    checks.heard('/::desktop', '/', report({ errors: [crash], links: [{ path: '/pricing', src: null, text: 'p' }] }));
    checks.heard('/pricing::phone', '/pricing', phoneReport());
    checks.learned([{ path: '/gone', status: 404 }, { path: '/pricing', status: 200 }]);
    checks.touched(['/']);
    const [home, pricing] = checks.problems([row('/'), row('/pricing')]);

    expect(home).toMatchObject({ checked: false, changed: true, count: 0 });
    expect(pricing).toMatchObject({ checked: true, changed: false });
    expect(checks.missing(report({ links: [{ path: '/gone', src: null, text: 'g' }, { path: '/pricing', src: null, text: 'p' }] }))).toEqual(['/gone']);
  });

  it('keeps the mark until someone looks at the page', () => {
    const checks = siteChecksState();
    checks.touched(['/']);
    checks.heard('/::desktop', '/', report());

    expect(checks.problems([row('/')])[0].changed).toBe(true);

    checks.seen('/');

    expect(checks.problems([row('/')])[0].changed).toBe(false);
  });

  it('lists the pages a phone card has reported on', () => {
    const checks = siteChecksState();
    checks.heard('/::desktop', '/', report());
    checks.heard('/pricing::phone', '/pricing', phoneReport());
    checks.touched(['/pricing']);
    checks.heard('/about::phone', '/about', phoneReport());

    expect(checks.phoned()).toEqual(['/about']);
    expect(checks.changedRoutes()).toEqual(['/pricing']);
  });

  it('remembers how the pages are ordered', () => {
    const checks = siteChecksState();

    expect(checks.order).toBe(PageOrder.Canvas);

    checks.order = PageOrder.Problems;

    expect(checks.order).toBe(PageOrder.Problems);
  });
});
