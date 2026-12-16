import { describe, expect, it } from 'vitest';
import { REPORT_TOP, partialReport, projectReport, reportSummary } from './project-report';
import { IssueKind, RULES, Severity, pageProblems, type Issue } from './site-issues';

const issue = (kind: IssueKind, severity: Severity, message = kind): Issue => ({ kind, severity, message, src: null, count: 1 });
const page = (route: string, issues: Issue[], checked = true) => pageProblems(route, route, issues, { checked, changed: false });

describe('projectReport', () => {
  it('waits until every page has been checked', () => {
    expect(projectReport([page('/', []), page('/about', [], false)])).toBeNull();
  });

  it('says the site is clean when nothing was found', () => {
    expect(projectReport([page('/', []), page('/about', [])])).toEqual({ pages: 2, checked: 2, complete: true, total: 0, top: [] });
  });

  it('puts the worst problems first, across pages, and caps the list', () => {
    const report = projectReport([
      page('/', [issue(IssueKind.CopySlop, Severity.Info), issue(IssueKind.TitleLong, Severity.Warning)]),
      page('/pricing', [issue(IssueKind.LinkBroken, Severity.Error), issue(IssueKind.TapSmall, Severity.Warning), issue(IssueKind.ImageNoAlt, Severity.Warning)])
    ])!;

    expect(report.total).toBe(5);
    expect(report.top).toHaveLength(REPORT_TOP);
    expect(report.top[0]).toMatchObject({ page: { route: '/pricing' }, issue: { kind: IssueKind.LinkBroken } });
    expect(report.top.map((one) => one.issue.severity)).not.toContain(Severity.Info);
  });
});

describe('partialReport', () => {
  it('waits for the first checked page', () => {
    expect(partialReport([page('/', [], false)])).toBeNull();
    expect(partialReport([])).toBeNull();
  });

  it('counts what is checked so far and what it found', () => {
    const report = partialReport([page('/', [issue(IssueKind.LinkBroken, Severity.Error)]), page('/about', [], false), page('/faq', [], false)])!;

    expect(report).toMatchObject({ pages: 3, checked: 1, complete: false, total: 1 });
    expect(report.top[0].issue.kind).toBe(IssueKind.LinkBroken);
  });

  it('is complete once every page is checked', () => {
    expect(partialReport([page('/', []), page('/about', [])])).toMatchObject({ checked: 2, complete: true });
  });
});

describe('reportSummary', () => {
  it('carries the count, the worst page and its label', () => {
    const report = projectReport([page('/pricing', [issue(IssueKind.LinkBroken, Severity.Error)]), page('/', [issue(IssueKind.CopySlop, Severity.Info)])])!;

    expect(reportSummary(report)).toEqual({ total: 2, page: '/pricing', reason: RULES[IssueKind.LinkBroken].label });
  });

  it('is empty-handed for a clean project', () => {
    expect(reportSummary(projectReport([page('/', [])])!)).toEqual({ total: 0, page: '', reason: '' });
  });
});
