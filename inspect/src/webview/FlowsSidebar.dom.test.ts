import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FlowsSidebar from './FlowsSidebar.svelte';
import { FlowMark } from './flow-status';
import { FocusKind } from './flows-focus';
import { IssueKind, PageOrder, Severity, pageProblems } from './site-issues';
import { Size } from './sizes';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const page = (route: string) => ({ route, dynamic: false, current: false, examples: [] }) as never;

const show = (onfocus = vi.fn(), marks = {}) => {
  mounted = mount(FlowsSidebar, { target: document.body, props: { flows: [{ flow: { slug: 'signup', name: 'Sign up' } } as never], rows: [page('/'), page('/pricing')], marks, onfocus } });
  flushSync();

  return onfocus;
};

describe('the Flows sidebar', () => {
  it('is one list: a header, the flows, a header, the pages', () => {
    show();

    expect(document.querySelectorAll('[role="tree"]')).toHaveLength(1);
    expect([...document.querySelectorAll('[data-testid="flows-side-header"], [role="treeitem"]')].map((el) => el.textContent?.trim())).toEqual(['Flows', 'Sign up', 'Pages', '/', '/pricing']);
  });

  it('focuses the frame of a page when it is clicked', () => {
    const onfocus = show();

    (document.querySelector('[data-route="/pricing"]') as HTMLElement).click();

    expect(onfocus).toHaveBeenCalledWith({ kind: FocusKind.Card, key: `/pricing::${Size.Desktop}` });
  });

  it('focuses the steps of a flow when it is clicked', () => {
    const onfocus = show();

    (document.querySelector('[data-slug="signup"]') as HTMLElement).click();

    expect(onfocus).toHaveBeenCalledWith({ kind: FocusKind.Flow, slug: 'signup' });
  });

  it('can be reached and used from the keyboard', () => {
    const onfocus = show();

    (document.querySelector('[data-slug="signup"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onfocus).toHaveBeenCalledWith({ kind: FocusKind.Flow, slug: 'signup' });
  });

  it('badges a flow that needs a recheck and one that is broken', () => {
    show(vi.fn(), { signup: FlowMark.Recheck });

    expect(document.querySelector('[data-slug="signup"] [data-testid="flows-side-mark"]')?.textContent?.trim()).toBe('Needs recheck');
  });

  it('shows no badge for a flow without a mark', () => {
    show(vi.fn(), { signup: FlowMark.None });

    expect(document.querySelector('[data-testid="flows-side-mark"]')).toBeNull();
  });

  describe('with problems', () => {
    const issue = { kind: IssueKind.LinkBroken, severity: Severity.Error, message: 'Go goes to /gone: 404', src: 'src/Nav.tsx:2:1', count: 1 };
    const found = (route: string, issues: (typeof issue)[]) => pageProblems(route, route, issues, { checked: true, changed: false });

    function showWith(order = PageOrder.Canvas) {
      const handlers = { onissue: vi.fn(), onfix: vi.fn(), onorder: vi.fn(), onfocus: vi.fn() };
      mounted = mount(FlowsSidebar, { target: document.body, props: { flows: [], rows: [page('/'), page('/pricing')], problems: [found('/', []), found('/pricing', [issue])], order, fileOf: () => 'src/routes/pricing/+page.svelte', ...handlers } });
      flushSync();

      return handlers;
    }

    it('puts the Problems list above the flows and the pages', () => {
      showWith();
      const tree = document.querySelector('[data-testid="flows-side"]')!;

      expect(tree.firstElementChild?.getAttribute('data-testid')).toBe('problems');
    });

    it('shows no Problems list when nothing was checked yet', () => {
      mounted = mount(FlowsSidebar, { target: document.body, props: { flows: [], rows: [page('/')], onfocus: vi.fn() } });
      flushSync();

      expect(document.querySelector('[data-testid="problems"]')).toBeNull();
    });

    it('marks each page in the list with its badge or its check', () => {
      showWith();

      expect(document.querySelector('[data-route="/pricing"] [data-testid="issue-badge"]')?.textContent?.trim()).toBe('1');
      expect(document.querySelector('[data-route="/"] [data-testid="issue-clean"]')).not.toBeNull();
    });

    it('lists the pages with most problems first when asked', () => {
      showWith(PageOrder.Problems);

      expect([...document.querySelectorAll('[data-testid="flows-side-item"]')].map((el) => el.getAttribute('data-route'))).toEqual(['/pricing', '/']);
    });

    it('opens the page and the element of an issue, and hands a prompt to the agent', () => {
      const { onissue, onfix } = showWith();
      (document.querySelector('[data-testid="problem-page"]') as HTMLElement).click();
      flushSync();
      (document.querySelector('[data-testid="problem-open"]') as HTMLElement).click();
      (document.querySelector('[data-testid="problem-fix"]') as HTMLElement).click();

      expect(onissue).toHaveBeenCalledWith(expect.objectContaining({ route: '/pricing' }), issue);
      expect(onfix.mock.calls[0][0]).toContain('src/routes/pricing/+page.svelte');
    });
  });
});
