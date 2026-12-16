import { describe, expect, it } from 'vitest';
import { AgentCheckout } from '../host/agent-runs/checkout';
import { FIXES_PER_RUN, RUNS_PER_DAY, agentFor, fixBatch, ledgerAfter, nextRuns, providerOf, type FixRun, type Ledger } from './proactive';
import { IssueKind, Severity, pageProblems, type Issue } from './site-issues';
import type { ProjectReport } from './project-report';

const issue = (kind: IssueKind, severity: Severity, message = kind): Issue => ({ kind, severity, message, src: null, count: 1 });
const page = pageProblems('/', '/', [], { checked: true, changed: false });
const reportOf = (issues: Issue[]): ProjectReport => ({ pages: 1, total: issues.length, top: issues.map((one) => ({ page, issue: one })) });
const EMPTY: Ledger = { day: '', runs: {}, keys: [] };

describe('nextRuns', () => {
  const mixed = reportOf([issue(IssueKind.LinkBroken, Severity.Error), issue(IssueKind.TitleLong, Severity.Warning), issue(IssueKind.TapSmall, Severity.Warning), issue(IssueKind.Exception, Severity.Error), issue(IssueKind.LinkUnreachable, Severity.Warning), issue(IssueKind.CopySlop, Severity.Info)]);
  const agents = (runs: FixRun[]) => runs.map((run) => run.agent);
  const titles = (count: number) => reportOf(Array.from({ length: count }, (_, i) => issue(IssueKind.TitleLong, Severity.Warning, `title ${i}`)));

  it('starts one run per agent carrying all of its problems, worst first', () => {
    const runs = nextRuns(mixed, EMPTY, '2026-12-15');

    expect(agents(runs).sort()).toEqual(['designer', 'developer', 'seo-geo']);
    const seo = runs.find((run) => run.agent === 'seo-geo')!;
    expect(seo.fixes.map((one) => one.issue.kind)).toEqual([IssueKind.LinkBroken, IssueKind.LinkUnreachable]);
    expect(seo.queued).toBe(0);
  });

  it('caps a run and says how many wait for the next one', () => {
    const [run] = nextRuns(titles(FIXES_PER_RUN + 4), EMPTY, '2026-12-15');

    expect(run.fixes).toHaveLength(FIXES_PER_RUN);
    expect(run.queued).toBe(4);
  });

  it('never repeats a problem it already tried, and the queued ones stay available', () => {
    const many = titles(FIXES_PER_RUN + 4);
    const after = ledgerAfter(EMPTY, nextRuns(many, EMPTY, '2026-12-15'), '2026-12-15');

    const [next] = nextRuns(many, after, '2026-12-15');

    expect(next.fixes).toHaveLength(4);
    expect(next.queued).toBe(0);
  });

  it('counts runs per agent, not problems', () => {
    const ledger = ledgerAfter(EMPTY, nextRuns(mixed, EMPTY, '2026-12-15'), '2026-12-15');

    expect(ledger.runs).toEqual({ designer: 1, developer: 1, 'seo-geo': 1 });
  });

  it('stops an agent for the day once its runs are spent, and starts again tomorrow', () => {
    let ledger = EMPTY;
    for (let n = 0; n < RUNS_PER_DAY; n++) {
      ledger = ledgerAfter(ledger, nextRuns(titles(n + 1), ledger, '2026-12-15'), '2026-12-15');
    }

    expect(nextRuns(titles(99), ledger, '2026-12-15')).toEqual([]);
    expect(nextRuns(titles(99), ledger, '2026-12-16')).toHaveLength(1);
  });

  it('keeps one spent agent from blocking the others', () => {
    const ledger: Ledger = { day: '2026-12-15', runs: { designer: RUNS_PER_DAY }, keys: [] };

    expect(agents(nextRuns(mixed, ledger, '2026-12-15')).sort()).toEqual(['developer', 'seo-geo']);
  });

  it('counts only today\'s runs against the budget', () => {
    const yesterday = ledgerAfter(EMPTY, nextRuns(mixed, EMPTY, '2026-12-14'), '2026-12-14');
    const today = ledgerAfter(yesterday, nextRuns(titles(2), yesterday, '2026-12-15'), '2026-12-15');

    expect(Object.values(today.runs)).toEqual([1]);
  });

  it('leaves notes alone: only warnings and errors get an agent', () => {
    expect(nextRuns(reportOf([issue(IssueKind.CopySlop, Severity.Info)]), EMPTY, '2026-12-15')).toEqual([]);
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
  const runs = nextRuns(reportOf([issue(IssueKind.LinkBroken, Severity.Error), issue(IssueKind.TitleLong, Severity.Warning)]), EMPTY, '2026-12-15');

  it('starts them all in worktrees, where agents do not meet', () => {
    expect(fixBatch(runs, AgentCheckout.Worktree, 2)).toEqual(runs);
  });

  it('starts one run at a time in the main checkout', () => {
    expect(fixBatch(runs, AgentCheckout.Main, 0)).toEqual(runs.slice(0, 1));
  });

  it('waits in the main checkout while an agent is busy', () => {
    expect(fixBatch(runs, AgentCheckout.Main, 1)).toEqual([]);
  });
});

describe('agentFor', () => {
  const at = (kind: IssueKind) => ({ page, issue: issue(kind, Severity.Warning) });

  it('hands each group to its agent, the designer first', () => {
    expect(agentFor(at(IssueKind.TitleLong))).toBe('designer');
    expect(agentFor(at(IssueKind.Exception))).toBe('developer');
    expect(agentFor(at(IssueKind.PageOverflow))).toBe('developer');
    expect(agentFor(at(IssueKind.LinkBroken))).toBe('seo-geo');
  });
});
