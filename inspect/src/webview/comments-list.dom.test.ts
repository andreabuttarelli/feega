import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CloudComment } from '../host/cloud-api';
import { ResolveAs } from '../messages';
import CommentsList from './CommentsList.svelte';
import { CommentsAccess } from './visitor-account';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const root: CloudComment = { id: 'c1', sessionId: 's1', authorId: 'u1', authorName: 'Vera', body: 'Titles stay short', selector: 'h1.title', sourceFile: 'src/routes/+page.svelte', sourceLine: 12, sourceCol: 3, parentId: null, createdAt: '2026-12-11T10:00:00Z', resolvedAt: null, resolvedBy: null };
const reply: CloudComment = { ...root, id: 'c2', authorName: 'Ada', body: 'Agreed', parentId: 'c1', createdAt: '2026-12-11T10:05:00Z' };

const shown = (access: CommentsAccess, handlers: Record<string, unknown> = {}) => {
  const props = { cloud: { enabled: true, comments: [root, reply], review: { status: 'open', revisions: [] }, error: '' }, picked: null, access, composing: false, onsubmit: vi.fn(), oncancel: vi.fn(), onresolve: vi.fn(), onselect: vi.fn(), oncopy: vi.fn(), onsend: vi.fn(), onpublish: vi.fn(), ...handlers };
  mounted = mount(CommentsList, { target: document.body, props: props as never });
  flushSync();

  return props;
};

const el = (testid: string) => document.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
const click = (testid: string) => (el(testid)!.click(), flushSync());

describe('send to agent', () => {
  it('hands the agent the comment with its replies', () => {
    const props = shown(CommentsAccess.Host);

    click('comment-send-agent');

    expect(props.onsend).toHaveBeenCalledWith(root, [reply]);
  });

  it('is for the developer: a visitor has no agent here', () => {
    shown(CommentsAccess.Visitor);

    expect(el('comment-send-agent')).toBeNull();
  });
});

describe('resolve', () => {
  it('resolves plainly by default', () => {
    const props = shown(CommentsAccess.Host);

    click('comment-resolve');
    click('comment-resolve-confirm');

    expect(props.onresolve).toHaveBeenCalledWith('c1', ResolveAs.Plain);
  });

  it('saves the comment as a design rule when asked', () => {
    const props = shown(CommentsAccess.Host);

    click('comment-resolve');
    click('comment-rule');
    click('comment-resolve-confirm');

    expect(props.onresolve).toHaveBeenCalledWith('c1', ResolveAs.DesignRule);
  });

  it('offers nothing to a visitor', () => {
    shown(CommentsAccess.Visitor);

    expect(el('comment-resolve')).toBeNull();
  });
});

describe('a comment on a page card of the flows canvas', () => {
  const page = { route: '/pricing', file: 'src/routes/pricing/+page.svelte' };

  it('composes against the page and submits a draft at the page file', () => {
    const props = shown(CommentsAccess.Host, { composing: true, page });
    const input = el('comment-input') as HTMLTextAreaElement;

    expect(el('comment-composer')?.textContent).toContain('/pricing');
    input.value = 'Too long';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    click('comment-send');

    expect(props.onsubmit).toHaveBeenCalledWith({ body: 'Too long', selector: 'page /pricing', sourceFile: 'src/routes/pricing/+page.svelte', sourceLine: 1, sourceCol: 1 });
  });
});
