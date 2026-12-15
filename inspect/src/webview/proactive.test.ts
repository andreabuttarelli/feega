import { describe, expect, it } from 'vitest';
import { AgentCheckout } from '../host/agent-runs/checkout';
import { FIXES_PER_DAY, fixBatch, ledgerAfter, nextFixes, providerOf, type Ledger } from './proactive';
import { IssueKind, Severity, pageProblems, type Issue } from './site-issues';
import type { ProjectReport } from './project-report';

const issue = (kind: IssueKind, severity: Severity, message = kind): Issue => ({ kind, severity, message, src: null, count: 1 });
const page = pageProblems('/', '/', [], { checked: true, changed: false });
const reportOf = (issues: Issue[]): ProjectReport => ({ pages: 1, total: issues.length, top: issues.map((one) => ({ page, issue: one })) });
const EMPTY: Ledger = { day: '', started: 0, keys: [] };

describe('nextFixes', () => {
  const report = reportOf([issue(IssueKind.LinkBroken, Severity.Error), issue(IssueKind.TitleLong, Severity.Warning), issue(IssueKind.TapSmall, Severity.Warning), issue(IssueKind.ImageNoAlt, Severity.Warning), issue(IssueKind.CopySlop, Severity.Info)]);

  it('starts the worst problems, at most a few a day', () => {
    const fixes = nextFixes(report, EMPTY, '2026-12-15');

    expect(fixes).toHaveLength(FIXES_PER_DAY);
    expect(fixes[0].issue.kind).toBe(IssueKind.LinkBroken);
  });

  it('never repeats a problem it already tried', () => {
    const tried = ledgerAfter(EMPTY, nextFixes(report, EMPTY, '2026-12-15').slice(0, 1), '2026-12-14');

    expect(nextFixes(report, tried, '2026-12-15').map((one) => one.issue.kind)).not.toContain(IssueKind.LinkBroken);
  });

  it('stops for the day once the daily budget is spent, and starts again tomorrow', () => {
    const spent = ledgerAfter(EMPTY, nextFixes(report, EMPTY, '2026-12-15'), '2026-12-15');

    expect(nextFixes(report, spent, '2026-12-15')).toEqual([]);
    expect(nextFixes(report, spent, '2026-12-16').length).toBeGreaterThan(0);
  });

  it('counts only today\'s starts against the budget', () => {
    const yesterday = ledgerAfter(EMPTY, nextFixes(report, EMPTY, '2026-12-14'), '2026-12-14');
    const today = ledgerAfter(yesterday, nextFixes(report, yesterday, '2026-12-15').slice(0, 1), '2026-12-15');

    expect(today.started).toBe(1);
  });

  it('leaves notes alone: only warnings and errors get an agent', () => {
    expect(nextFixes(reportOf([issue(IssueKind.CopySlop, Severity.Info)]), EMPTY, '2026-12-15')).toEqual([]);
  });
});

describe('providerOf', () => {
  it('uses the agent of the open chat, else the first installed one', () => {
    expect(providerOf('codex', [{ id: 'claude', installed: true }])).toBe('codex');
    expect(providerOf(null, [{ id: 'gemini', installed: false }, { id: 'claude', installed: true }])).toBe('claude');
    expect(providerOf(null, [{ id: 'gemini', installed: false }])).toBeNull();
  });
});

describe('fixBatch', () => {
  const fixes = nextFixes(reportOf([issue(IssueKind.LinkBroken, Severity.Error), issue(IssueKind.TitleLong, Severity.Warning)]), EMPTY, '2026-12-15');

  it('starts them all in worktrees, where agents do not meet', () => {
    expect(fixBatch(fixes, AgentCheckout.Worktree, 2)).toEqual(fixes);
  });

  it('starts one at a time in the main checkout', () => {
    expect(fixBatch(fixes, AgentCheckout.Main, 0)).toEqual(fixes.slice(0, 1));
  });

  it('waits in the main checkout while an agent is busy', () => {
    expect(fixBatch(fixes, AgentCheckout.Main, 1)).toEqual([]);
  });
});
