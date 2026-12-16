import { describe, expect, it } from 'vitest';
import { Ending, flipOf, scriptOf, type Facts } from './onboarding-script';
import { partialReport, projectReport } from './project-report';
import { IssueKind, Severity, pageProblems, type Issue } from './site-issues';

const issue = (kind: IssueKind, severity: Severity): Issue => ({ kind, severity, message: kind, src: null, count: 1 });
const page = (route: string, issues: Issue[]) => pageProblems(route, route, issues, { checked: true, changed: false });

const FACTS: Facts = { framework: 'Next.js', pages: 6, fonts: ['Inter', 'Fraunces'], colours: 12 };
const BROKEN = [page('/pricing', [issue(IssueKind.LinkBroken, Severity.Error), issue(IssueKind.TapSmall, Severity.Warning)]), page('/', [issue(IssueKind.CopySlop, Severity.Info), issue(IssueKind.TitleLong, Severity.Warning)])];

describe('the Designer script', () => {
  it('greets with a compliment built from the real facts', () => {
    const [greeting] = scriptOf({ facts: FACTS, report: null, provider: true, hurried: false }).lines;

    expect(greeting.text).toContain('Next.js');
    expect(greeting.text).toContain('6 pages');
    expect(greeting.text).toContain('Inter and Fraunces');
    expect(greeting.text).toContain('12 colours');
  });

  it('reads naturally with the framework, and without it when the pages are all there is', () => {
    const named = scriptOf({ facts: FACTS, report: null, provider: true, hurried: false }).lines[0].text;
    const unnamed = scriptOf({ facts: { ...FACTS, framework: null, fonts: [], colours: 0 }, report: null, provider: true, hurried: false }).lines[0].text;

    expect(named).toContain("Hi, I'm the design lead. I run the design team. A Next.js project with 6 pages is a solid base.");
    expect(unnamed).toBe("Hi, I'm the design lead. I run the design team. 6 pages is a good start.");
  });

  it('lists a finding once when two top issues read the same', () => {
    const twins = projectReport([page('/', [issue(IssueKind.LinkBroken, Severity.Error)]), page('/', [issue(IssueKind.LinkBroken, Severity.Error)])])!;
    const found = scriptOf({ facts: FACTS, report: twins, provider: true, hurried: false }).lines.at(-1)!;

    expect(found.items).toEqual(['Broken link on /']);
    expect(found.text).toContain('2 things');
  });

  it('names only the facts it has', () => {
    const [greeting] = scriptOf({ facts: { framework: null, pages: 0, fonts: [], colours: 0 }, report: null, provider: true, hurried: false }).lines;

    expect(greeting.text).not.toMatch(/\d/);
    expect(greeting.text).toContain('design lead');
  });

  it('talks about Feega, the Designer and the colleagues while it waits, without inventing issues', () => {
    const script = scriptOf({ facts: FACTS, report: null, provider: true, hurried: false });
    const said = script.lines.map((line) => line.text).join(' ');

    expect(script.ending).toBe(Ending.Scanning);
    expect(said).toContain('AI design team');
    expect(said).toContain('layout, type, colour and mobile');
    expect([...new Set(script.lines.map((line) => line.avatar))]).toEqual(['designer', 'developer', 'seo-geo', 'growth']);
    expect(script.lines.every((line) => !line.items)).toBe(true);
  });

  it('gives numbers and the top issues from a partial report, with the live count', () => {
    const report = partialReport([page('/pricing', [issue(IssueKind.LinkBroken, Severity.Error)]), { ...page('/', []), checked: false }, { ...page('/faq', []), checked: false }])!;
    const script = scriptOf({ facts: FACTS, report, provider: true, hurried: false });
    const found = script.lines.at(-1)!;

    expect(script.ending).toBe(Ending.Issues);
    expect(found.text).toBe('So far I checked 1 of 3 pages and found 1 thing to improve.');
    expect(found.items).toEqual(['Broken link on /pricing']);
    expect(found.progress).toBe('checking 1 / 3');
  });

  it('turns the same line into the final numbers when the scan completes', () => {
    const partial = scriptOf({ facts: FACTS, report: partialReport([page('/', [issue(IssueKind.LinkBroken, Severity.Error)]), { ...page('/a', []), checked: false }]), provider: true, hurried: false });
    const done = scriptOf({ facts: FACTS, report: projectReport([page('/', [issue(IssueKind.LinkBroken, Severity.Error)]), page('/a', [])]), provider: true, hurried: false });

    expect(done.lines).toHaveLength(partial.lines.length);
    expect(done.lines.at(-1)!.id).toBe(partial.lines.at(-1)!.id);
    expect(done.lines.at(-1)!.text).toBe('Done: 2 pages checked, 1 thing to improve.');
    expect(done.lines.at(-1)!.progress).toBeUndefined();
  });

  it('hurries to a clean offer when nothing arrived in time', () => {
    const script = scriptOf({ facts: FACTS, report: null, provider: true, hurried: true });

    expect(script.ending).toBe(Ending.Clean);
    expect(script.lines.at(-2)!.text).toBe('Still checking your 6 pages. Nothing found yet.');
    expect(script.lines.at(-1)!.text).toContain('design pass');
  });

  it('says the pages look clean so far when a partial report has no issues', () => {
    const script = scriptOf({ facts: FACTS, report: partialReport([page('/', []), { ...page('/a', []), checked: false }]), provider: true, hurried: false });

    expect(script.ending).toBe(Ending.Clean);
    expect(script.lines.at(-2)!.text).toBe('So far I checked 1 of 2 pages. They look clean.');
  });

  it('says which agent takes how many, as the fixes will really start', () => {
    const plan = [{ name: 'Designer', count: 8 }, { name: 'SEO & GEO', count: 3 }];
    const script = scriptOf({ facts: FACTS, report: projectReport(BROKEN), provider: true, hurried: false, plan });

    expect(script.lines.find((line) => line.id === 'plan')?.text).toBe('Designer is taking 8, SEO & GEO 3.');
  });

  it('says one thing in the singular', () => {
    const report = projectReport([page('/', [issue(IssueKind.LinkBroken, Severity.Error)])]);

    expect(scriptOf({ facts: FACTS, report, provider: true, hurried: false }).lines.at(-1)!.text).toBe('Done: 1 page checked, 1 thing to improve.');
  });

  it('says so when nothing needs fixing and offers a design pass', () => {
    const script = scriptOf({ facts: FACTS, report: projectReport([page('/', [])]), provider: true, hurried: false });

    expect(script.ending).toBe(Ending.Clean);
    expect(script.lines.at(-2)!.text).toBe('Done: 1 page checked, nothing to fix.');
    expect(script.lines.at(-1)?.text).toContain('design pass');
  });

  it('asks to install a coding agent when none is installed', () => {
    const script = scriptOf({ facts: FACTS, report: projectReport(BROKEN), provider: false, hurried: false });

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
