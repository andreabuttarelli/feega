import { describe, expect, it } from 'vitest';
import { Group, IssueKind, LIMITS, RULES, Severity, bridgeRules, issuesOfReport, mergeIssues, pageProblems, severityRank, sortByProblems, type CheckReport } from './site-issues';

const empty: CheckReport = { path: '/', viewport: { w: 1280, h: 800 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [] };
const phone: CheckReport = { ...empty, viewport: { w: 390, h: 844 } };

describe('RULES', () => {
  it('gives every kind a severity, a group and a label', () => {
    for (const kind of Object.values(IssueKind)) {
      expect(RULES[kind].label).not.toBe('');
      expect(Object.values(Severity)).toContain(RULES[kind].severity);
      expect(Object.values(Group)).toContain(RULES[kind].group);
    }
  });

  it('asks the page for the same tolerance the rules judge by', () => {
    expect(bridgeRules()).toEqual({ tolerance: RULES[IssueKind.ElementOverflow].threshold, maxElements: LIMITS.elements, linkCap: LIMITS.links });
  });

  it('ranks an error above a warning above a note', () => {
    expect(severityRank(Severity.Error)).toBeGreaterThan(severityRank(Severity.Warning));
    expect(severityRank(Severity.Warning)).toBeGreaterThan(severityRank(Severity.Info));
  });
});

describe('issuesOfReport: errors', () => {
  const error = (kind: string, message: string, extra = {}) => ({ kind, message, count: 1, src: null, ...extra });

  it.each([
    ['exception', 'x is not defined', IssueKind.Exception],
    ['console', 'bad prop', IssueKind.Console],
    ['resource', 'img failed to load: /a.png', IssueKind.Resource]
  ])('turns a %s error into its issue', (kind, message, expected) => {
    const [issue] = issuesOfReport({ ...empty, errors: [error(kind, message)] }, { statuses: {} });

    expect(issue).toMatchObject({ kind: expected, severity: RULES[expected].severity, message, count: 1 });
  });

  it('tells a server error from a client error from no answer', () => {
    const issues = issuesOfReport({ ...empty, errors: [error('request', 'GET /a: 500', { status: 500 }), error('request', 'GET /b: 404', { status: 404 }), error('request', 'GET /c: failed')] }, { statuses: {} });

    expect(issues.map((i) => i.kind)).toEqual([IssueKind.RequestServer, IssueKind.RequestClient, IssueKind.RequestFailed]);
  });

  it('keeps the element that asked, and how many times', () => {
    const [issue] = issuesOfReport({ ...empty, errors: [error('resource', 'img failed to load: /a.png', { src: 'src/Hero.tsx:3:5', count: 4 })] }, { statuses: {} });

    expect(issue).toMatchObject({ src: 'src/Hero.tsx:3:5', count: 4 });
  });
});

describe('issuesOfReport: links', () => {
  const link = (path: string, extra = {}) => ({ path, src: 'src/Nav.tsx:2:1', text: 'Go', ...extra });
  const issues = (links: ReturnType<typeof link>[], statuses: Record<string, number | null> = {}) => issuesOfReport({ ...empty, links }, { statuses });

  it('says nothing about a link to a page that exists and answers', () => {
    expect(issues([link('/pricing'), link('/blog/hello')], { '/pricing': 200, '/blog/hello': 200 })).toEqual([]);
  });

  it('flags a link whose page answers 404', () => {
    expect(issues([link('/blog/gone')], { '/blog/gone': 404 })).toEqual([{ kind: IssueKind.LinkBroken, severity: Severity.Error, message: 'Go goes to /blog/gone: 404', src: 'src/Nav.tsx:2:1', count: 1 }]);
  });

  it('does not call a link broken because the project has no page file for it', () => {
    expect(issues([link('/careers'), link('/wiki/a/raw')], { '/careers': 200, '/wiki/a/raw': 200 })).toEqual([]);
  });

  it('flags a link nobody could reach', () => {
    expect(issues([link('/pricing')], { '/pricing': null }).map((i) => [i.kind, i.severity])).toEqual([[IssueKind.LinkUnreachable, Severity.Warning]]);
  });

  it('waits for a status it does not have yet', () => {
    expect(issues([link('/pricing')])).toEqual([]);
  });

  it('flags a file that is gone', () => {
    expect(issues([link('/cv.pdf')], { '/cv.pdf': 404 }).map((i) => i.kind)).toEqual([IssueKind.LinkBroken]);
  });

  it('counts the places that point at the same broken page from the same element', () => {
    const [issue] = issues([link('/gone'), link('/gone', { text: 'Go' })], { '/gone': 404 });

    expect(issue.count).toBe(1);
    expect(issues([link('/gone'), link('/gone', { src: 'src/Foot.tsx:1:1' })], { '/gone': 404 })).toHaveLength(2);
  });
});

describe('issuesOfReport: mobile', () => {
  it('says nothing about overflow measured on a wide page', () => {
    const wide = { ...empty, overflow: { page: { scrollWidth: 1400, width: 1280 }, elements: [{ src: 'src/A.tsx:1:1', tag: 'div', overflow: 120 }] }, clipped: [{ src: null, tag: 'h1', text: 'x', overflow: 40 }] };

    expect(issuesOfReport(wide, { statuses: {} })).toEqual([]);
  });

  it('reports a phone page that scrolls sideways, the elements that spill and the text that is cut', () => {
    const report = { ...phone, overflow: { page: { scrollWidth: 620, width: 390 }, elements: [{ src: 'src/Hero.tsx:9:5', tag: 'img', overflow: 150 }] }, clipped: [{ src: 'src/Title.tsx:4:3', tag: 'h1', text: 'A very long headline', overflow: 100 }] };

    expect(issuesOfReport(report, { statuses: {} })).toEqual([
      { kind: IssueKind.PageOverflow, severity: Severity.Error, message: 'The page scrolls sideways: 620px wide on a 390px screen', src: null, count: 1 },
      { kind: IssueKind.ElementOverflow, severity: Severity.Warning, message: '<img> sticks out 150px past the screen', src: 'src/Hero.tsx:9:5', count: 1 },
      { kind: IssueKind.TextClipped, severity: Severity.Warning, message: '<h1> cuts off its text: "A very long headline"', src: 'src/Title.tsx:4:3', count: 1 }
    ]);
  });

  it('calls a screen as wide as the limit a phone, and a wider one not', () => {
    const at = (w: number) => ({ ...empty, viewport: { w, h: 800 }, overflow: { page: { scrollWidth: 900, width: w }, elements: [] } });

    expect(issuesOfReport(at(LIMITS.phoneWidth), { statuses: {} })).toHaveLength(1);
    expect(issuesOfReport(at(LIMITS.phoneWidth + 1), { statuses: {} })).toEqual([]);
  });
});

describe('mergeIssues', () => {
  const issue = (message: string, count: number) => ({ kind: IssueKind.Console, severity: Severity.Warning, message, src: null, count });

  it('joins the issues of several reports, the same one once with the larger count', () => {
    expect(mergeIssues([[issue('a', 1), issue('b', 2)], [issue('a', 3)]])).toEqual([issue('a', 3), issue('b', 2)]);
  });

  it('puts the worst first', () => {
    const error = { ...issue('e', 1), kind: IssueKind.Exception, severity: Severity.Error };

    expect(mergeIssues([[issue('a', 1), error]]).map((i) => i.message)).toEqual(['e', 'a']);
  });
});

describe('pageProblems and sortByProblems', () => {
  const warn = { kind: IssueKind.Console, severity: Severity.Warning, message: 'a', src: null, count: 1 };
  const bad = { ...warn, kind: IssueKind.Exception, severity: Severity.Error };

  it('counts the issues, names the worst severity and whether it was checked', () => {
    expect(pageProblems('/a', '/a', [warn, bad], { checked: true, changed: false })).toMatchObject({ count: 2, worst: Severity.Error, checked: true });
    expect(pageProblems('/a', '/a', [], { checked: false, changed: true })).toMatchObject({ count: 0, worst: null, checked: false, changed: true });
  });

  it('sorts by number of issues, then by worst severity, then keeps the order of the canvas', () => {
    const page = (route: string, issues: (typeof warn)[]) => pageProblems(route, route, issues, { checked: true, changed: false });
    const pages = [page('/clean', []), page('/one-error', [bad]), page('/two-warnings', [warn, { ...warn, message: 'b' }]), page('/one-warning', [warn]), page('/also-clean', [])];

    expect(sortByProblems(pages).map((p) => p.route)).toEqual(['/two-warnings', '/one-error', '/one-warning', '/clean', '/also-clean']);
  });
});

describe('pixel counts in messages', () => {
  const small = { src: 'src/Buy.tsx:2:1', text: 'Buy', w: 48.578125, h: 31.234375 };
  const facts = { titles: [], crowded: [], fonts: [], sizes: [14.4, 16.000001, 18.25, 20, 24, 30.333333, 32, 36, 40], slop: [], noAlt: [], smallTargets: [small] };
  const messages = (report: CheckReport) => issuesOfReport(report, { statuses: {} }).map((issue) => issue.message);

  it('shows at most one decimal on a target that is hard to tap', () => {
    expect(messages({ ...empty, design: facts })[0]).toBe('48.6×31.2px is hard to tap: a finger needs 44×44px. Grow the padding.');
  });

  it('shows at most one decimal on the text sizes', () => {
    expect(messages({ ...empty, design: facts })[1]).toContain('(14.4, 16, 18.3, 20, 24, 30.3, 32, 36, 40px)');
  });

  it('shows at most one decimal on what spills out of a phone', () => {
    const report = { ...phone, overflow: { page: { scrollWidth: 620.4375, width: 390.0625 }, elements: [{ src: null, tag: 'img', overflow: 150.28125 }] } };

    expect(messages(report)).toEqual(['The page scrolls sideways: 620.4px wide on a 390.1px screen', '<img> sticks out 150.3px past the screen']);
  });

  it('still reports a target a hair under the limit, rounded', () => {
    const almost = { ...facts, smallTargets: [{ ...small, w: 43.96, h: 44 }] };

    expect(messages({ ...empty, design: almost })[0]).toBe('44×44px is hard to tap: a finger needs 44×44px. Grow the padding.');
  });
});
