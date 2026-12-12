import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProblemsList from './ProblemsList.svelte';
import { IssueKind, PageOrder, Severity, pageProblems, type Issue, type PageProblems } from './site-issues';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const issue = (message: string, extra: Partial<Issue> = {}): Issue => ({ kind: IssueKind.LinkBroken, severity: Severity.Error, message, src: 'src/Nav.tsx:2:1', count: 1, ...extra });
const page = (route: string, issues: Issue[], state = { checked: true, changed: false }) => pageProblems(route, route, issues, state);

type Handlers = { onissue: ReturnType<typeof vi.fn>; onfix: ReturnType<typeof vi.fn>; onorder: ReturnType<typeof vi.fn> };

function show(pages: PageProblems[], order = PageOrder.Canvas): Handlers {
  const handlers = { onissue: vi.fn(), onfix: vi.fn(), onorder: vi.fn() };
  mounted = mount(ProblemsList, { target: document.body, props: { pages, order, fileOf: (route: string) => (route === '/pricing' ? 'src/routes/pricing/+page.svelte' : null), ...handlers } });
  flushSync();

  return handlers;
}

const rows = () => [...document.querySelectorAll('[data-testid="problem-page"]')].map((el) => el.getAttribute('data-route'));
const text = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent?.replace(/\s+/g, ' ').trim();

describe('the Problems list', () => {
  it('lists the pages with problems, the one with most first, and leaves the clean ones out', () => {
    show([page('/clean', []), page('/one', [issue('a')]), page('/two', [issue('b'), issue('c', { severity: Severity.Warning })])]);

    expect(rows()).toEqual(['/two', '/one']);
  });

  it('shows a badge with the count and the colour of the worst severity', () => {
    show([page('/two', [issue('b', { severity: Severity.Warning }), issue('c')])]);
    const badge = document.querySelector('[data-testid="problem-page"] [data-testid="issue-badge"]')!;

    expect(badge.textContent?.trim()).toBe('2');
    expect(badge.getAttribute('data-severity')).toBe(Severity.Error);
  });

  it('says how many problems on how many pages', () => {
    show([page('/clean', []), page('/two', [issue('b'), issue('c')]), page('/one', [issue('a')])]);

    expect(text('problems-summary')).toBe('3 problems on 2 pages');
  });

  it('says the site is clean once every page was checked and none has a problem', () => {
    show([page('/a', []), page('/b', [])]);

    expect(text('problems-summary')).toBe('No problems on 2 pages');
    expect(rows()).toEqual([]);
  });

  it('says it is still looking while pages are unchecked', () => {
    show([page('/a', [], { checked: true, changed: false }), page('/b', [], { checked: false, changed: false })]);

    expect(text('problems-summary')).toBe('Checking pages: 1 of 2');
  });

  it('opens a page to show its issues, and folds it again', () => {
    show([page('/two', [issue('Go goes to /gone: 404'), issue('boom', { kind: IssueKind.Exception, src: null, count: 3 })])]);

    expect(document.querySelectorAll('[data-testid="problem-issue"]')).toHaveLength(0);

    (document.querySelector('[data-testid="problem-page"]') as HTMLElement).click();
    flushSync();

    expect([...document.querySelectorAll('[data-testid="problem-open"]')].map((el) => el.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Go goes to /gone: 404 src/Nav.tsx:2:1', 'boom ×3']);

    (document.querySelector('[data-testid="problem-page"]') as HTMLElement).click();
    flushSync();

    expect(document.querySelectorAll('[data-testid="problem-issue"]')).toHaveLength(0);
  });

  it('marks a page an edit touched', () => {
    show([page('/a', [issue('x')], { checked: true, changed: true })]);

    expect(text('problem-changed')).toBe('changed');
  });

  it('opens the page and the element when an issue is clicked', () => {
    const { onissue } = show([page('/pricing', [issue('Go goes to /gone: 404')])]);
    (document.querySelector('[data-testid="problem-page"]') as HTMLElement).click();
    flushSync();
    (document.querySelector('[data-testid="problem-open"]') as HTMLElement).click();

    expect(onissue).toHaveBeenCalledWith(expect.objectContaining({ route: '/pricing' }), expect.objectContaining({ message: 'Go goes to /gone: 404' }));
  });

  it('hands the agent a prompt for the issue, and sends nothing itself', () => {
    const { onfix } = show([page('/pricing', [issue('Go goes to /gone: 404')])]);
    (document.querySelector('[data-testid="problem-page"]') as HTMLElement).click();
    flushSync();
    (document.querySelector('[data-testid="problem-fix"]') as HTMLElement).click();

    expect(onfix).toHaveBeenCalledWith(['Fix a problem on the page /pricing (src/routes/pricing/+page.svelte).', 'Problem: Broken link. Go goes to /gone: 404', 'Where: src/Nav.tsx:2:1', 'Find the cause in the code and fix it.'].join('\n'));
  });

  it('turns the order of the pages by problems on and off', () => {
    const { onorder } = show([page('/a', [issue('x')])]);
    const toggle = document.querySelector('[data-testid="problems-sort"]') as HTMLElement;

    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    toggle.click();

    expect(onorder).toHaveBeenCalledWith(PageOrder.Problems);
  });

  it('turns it off when it is on', () => {
    const { onorder } = show([page('/a', [issue('x')])], PageOrder.Problems);
    (document.querySelector('[data-testid="problems-sort"]') as HTMLElement).click();

    expect(onorder).toHaveBeenCalledWith(PageOrder.Canvas);
  });

  it('shows nothing before any page was checked', () => {
    show([page('/a', [], { checked: false, changed: false })]);

    expect(text('problems-summary')).toBe('Checking pages: 0 of 1');
  });
});
