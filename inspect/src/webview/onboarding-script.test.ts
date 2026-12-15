import { describe, expect, it } from 'vitest';
import { Ending, flipOf, scriptOf, type Facts } from './onboarding-script';
import { projectReport } from './project-report';
import { IssueKind, Severity, pageProblems, type Issue } from './site-issues';

const issue = (kind: IssueKind, severity: Severity): Issue => ({ kind, severity, message: kind, src: null, count: 1 });
const page = (route: string, issues: Issue[]) => pageProblems(route, route, issues, { checked: true, changed: false });

const FACTS: Facts = { framework: 'Next.js', pages: 6, fonts: ['Inter', 'Fraunces'], colours: 12 };
const BROKEN = [page('/pricing', [issue(IssueKind.LinkBroken, Severity.Error), issue(IssueKind.TapSmall, Severity.Warning)]), page('/', [issue(IssueKind.CopySlop, Severity.Info), issue(IssueKind.TitleLong, Severity.Warning)])];

describe('the Designer script', () => {
  it('greets with a compliment built from the real facts', () => {
    const [greeting] = scriptOf({ facts: FACTS, report: null, provider: true }).lines;

    expect(greeting.text).toContain('Next.js');
    expect(greeting.text).toContain('6 pages');
    expect(greeting.text).toContain('Inter and Fraunces');
    expect(greeting.text).toContain('12 colours');
  });

  it('reads naturally with the framework, and without it when the pages are all there is', () => {
    const named = scriptOf({ facts: FACTS, report: null, provider: true }).lines[0].text;
    const unnamed = scriptOf({ facts: { ...FACTS, framework: null, fonts: [], colours: 0 }, report: null, provider: true }).lines[0].text;

    expect(named).toContain("Hi, I'm Designer. A Next.js project with 6 pages is a solid base.");
    expect(unnamed).toBe("Hi, I'm Designer. 6 pages is a good start.");
  });

  it('lists a finding once when two top issues read the same', () => {
    const twins = projectReport([page('/', [issue(IssueKind.LinkBroken, Severity.Error)]), page('/', [issue(IssueKind.LinkBroken, Severity.Error)])])!;
    const [, found] = scriptOf({ facts: FACTS, report: twins, provider: true }).lines;

    expect(found.items).toEqual(['Broken link on /']);
    expect(found.text).toContain('2 things');
  });

  it('names only the facts it has', () => {
    const [greeting] = scriptOf({ facts: { framework: null, pages: 0, fonts: [], colours: 0 }, report: null, provider: true }).lines;

    expect(greeting.text).not.toMatch(/\d/);
    expect(greeting.text).toContain('Designer');
  });

  it('waits while the pages are still being checked, without inventing issues', () => {
    const script = scriptOf({ facts: FACTS, report: null, provider: true });

    expect(script.ending).toBe(Ending.Scanning);
    expect(script.lines).toHaveLength(1);
  });

  it('reports the count and the three real issues, then introduces the team', () => {
    const script = scriptOf({ facts: FACTS, report: projectReport(BROKEN), provider: true });
    const found = script.lines[1];

    expect(script.ending).toBe(Ending.Issues);
    expect(found.text).toBe('Meanwhile I found 4 things to improve.');
    expect(found.items).toHaveLength(3);
    expect(found.items?.[0]).toBe('Broken link on /pricing');
    expect(script.lines[2].text).toBe("We'll fix them with Developer, SEO & GEO and Growth. We look after your app and help it grow.");
  });

  it('says one thing in the singular', () => {
    const report = projectReport([page('/', [issue(IssueKind.LinkBroken, Severity.Error)])]);

    expect(scriptOf({ facts: FACTS, report, provider: true }).lines[1].text).toBe('Meanwhile I found 1 thing to improve.');
  });

  it('says so when nothing needs fixing and offers a design pass', () => {
    const script = scriptOf({ facts: FACTS, report: projectReport([page('/', [])]), provider: true });

    expect(script.ending).toBe(Ending.Clean);
    expect(script.lines[1].text).toContain('nothing to fix');
    expect(script.lines.at(-1)?.text).toContain('design pass');
  });

  it('asks to install a coding agent when none is installed', () => {
    const script = scriptOf({ facts: FACTS, report: projectReport(BROKEN), provider: false });

    expect(script.ending).toBe(Ending.NoProvider);
    expect(script.lines.at(-1)?.text).toContain('coding agent');
  });
});

describe('the flight into the rail', () => {
  it('scales and moves the chat onto the avatar', () => {
    const from = { left: 0, top: 0, width: 1000, height: 800 };
    const to = { left: 20, top: 100, width: 40, height: 40 };

    expect(flipOf(from, to)).toEqual({ x: -460, y: -280, scaleX: 0.04, scaleY: 0.05 });
  });
});
