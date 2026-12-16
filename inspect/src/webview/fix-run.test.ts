import { describe, expect, it } from 'vitest';
import { IssueKind, Severity, pageProblems, type Issue } from './site-issues';
import { runPrompt, taskOf } from './fix-run';
import type { FixRun } from './proactive';

const issue = (kind: IssueKind, src: string | null = null): Issue => ({ kind, severity: Severity.Warning, message: kind, src, count: 1 });
const at = (route: string, one: Issue) => ({ page: pageProblems(route, route, [one], { checked: true, changed: false }), issue: one });
const runOf = (fixes: FixRun['fixes'], queued = 0): FixRun => ({ agent: 'designer', fixes, queued });

describe('taskOf', () => {
  it('titles the run by how many problems and where', () => {
    const one = taskOf(runOf([at('/', issue(IssueKind.TitleLong))]));
    const three = taskOf(runOf([at('/', issue(IssueKind.TitleLong)), at('/', issue(IssueKind.TapSmall)), at('/', issue(IssueKind.ImageNoAlt))]));
    const spread = taskOf(runOf([at('/', issue(IssueKind.TitleLong)), at('/pricing', issue(IssueKind.TapSmall))]));

    expect(one.title).toBe('Fixing 1 problem on /');
    expect(three.title).toBe('Fixing 3 problems on /');
    expect(spread.title).toBe('Fixing 2 problems across 2 pages');
  });

  it('lists each problem with its file and line, openable', () => {
    const task = taskOf(runOf([at('/', issue(IssueKind.TitleLong, 'src/routes/+page.svelte:12:3')), at('/', issue(IssueKind.TapSmall))]));

    expect(task.rows[0]).toMatchObject({ where: 'src/routes/+page.svelte:12', at: { file: 'src/routes/+page.svelte', line: 12, col: 3 } });
    expect(task.rows[1]).toMatchObject({ where: '/', at: null });
  });

  it('says how many wait for the next run', () => {
    expect(taskOf(runOf([at('/', issue(IssueKind.TitleLong))], 4)).queued).toBe(4);
  });
});

describe('runPrompt', () => {
  const file = (route: string) => (route === '/' ? 'src/routes/+page.svelte' : null);

  it('keeps the single-problem prompt as it was', () => {
    const prompt = runPrompt(runOf([at('/', issue(IssueKind.TitleLong))]), file);

    expect(prompt).toContain('Fix a problem on the page / (src/routes/+page.svelte).');
    expect(prompt).toContain('End with one sentence on why it helps a visitor.');
  });

  it('carries every problem of a batch in one prompt', () => {
    const prompt = runPrompt(runOf([at('/', issue(IssueKind.TitleLong)), at('/pricing', issue(IssueKind.TapSmall))], 3), file);

    expect(prompt).toContain('Fix these 2 problems');
    expect(prompt).toContain('1. Fix a problem on the page /');
    expect(prompt).toContain('2. Fix a problem on the page /pricing');
  });
});
