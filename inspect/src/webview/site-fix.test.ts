import { describe, expect, it } from 'vitest';
import { fixPrompt, openOfIssue } from './site-fix';
import { IssueKind, Severity, type Issue, type PageProblems } from './site-issues';
import { Size } from './sizes';

const issue = (extra: Partial<Issue> = {}): Issue => ({ kind: IssueKind.LinkBroken, severity: Severity.Error, message: 'Go goes to /gone: 404', src: 'src/Nav.tsx:2:1', count: 1, ...extra });
const page: PageProblems = { route: '/pricing', path: '/pricing', issues: [], count: 0, worst: null, checked: true, changed: false };

describe('fixPrompt', () => {
  it('names the page, the file of the page, the problem and where it was written', () => {
    expect(fixPrompt(page, 'src/routes/pricing/+page.svelte', issue())).toBe(
      ['Fix a problem on the page /pricing (src/routes/pricing/+page.svelte).', 'Problem: Broken link. Go goes to /gone: 404', 'Where: src/Nav.tsx:2:1', 'Find the cause in the code and fix it.'].join('\n')
    );
  });

  it('says how often it happened, when it happened more than once', () => {
    expect(fixPrompt(page, null, issue({ count: 3 }))).toContain('Seen 3 times.');
    expect(fixPrompt(page, null, issue({ count: 1 }))).not.toContain('Seen');
  });

  it('does not invent a file or a place it does not know', () => {
    const prompt = fixPrompt(page, null, issue({ src: null }));

    expect(prompt).toContain('the page /pricing.');
    expect(prompt).not.toContain('Where');
  });

  it('says the screen size for a problem seen on a phone', () => {
    expect(fixPrompt(page, null, issue({ kind: IssueKind.PageOverflow, message: 'The page scrolls sideways' }))).toContain('Seen on a phone screen.');
  });
});

describe('openOfIssue', () => {
  it('opens the page where the problem was seen and selects the element', () => {
    expect(openOfIssue(page, issue())).toEqual({ route: '/pricing', size: Size.Desktop, select: 'src/Nav.tsx:2:1' });
  });

  it('opens a mobile problem at phone size', () => {
    expect(openOfIssue(page, issue({ kind: IssueKind.ElementOverflow }))).toMatchObject({ size: Size.Phone });
  });

  it('opens the page alone when the problem has no element', () => {
    expect(openOfIssue(page, issue({ src: null }))).toEqual({ route: '/pricing', size: Size.Desktop });
  });
});
