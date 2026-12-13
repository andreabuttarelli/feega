import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionState, type SessionView } from '../host/git-session/view';
import SessionBar from './SessionBar.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ACTIVE: SessionView = { state: SessionState.Active, label: 'On Feega session', branch: 'main', changes: 3, files: 2, dirty: [], canApply: true, canDiscard: true };

function show(view: SessionView | null) {
  const calls = { apply: vi.fn(), discard: vi.fn(), changes: vi.fn() };
  mounted = mount(SessionBar, { target: document.body, props: { view, onapply: calls.apply, ondiscard: calls.discard, onchanges: calls.changes } });
  flushSync();

  return calls;
}

const text = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent?.trim();
const button = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;

describe('the session bar', () => {
  it('shows the branch, the counts and the state', () => {
    show(ACTIVE);

    expect(text('session-branch')).toBe('main');
    expect(text('session-count')).toBe('3 changes · 2 files');
    expect(text('session-state')).toBe('On Feega session');
  });

  it('says Applied once applied', () => {
    show({ ...ACTIVE, state: SessionState.Applied, label: 'Applied', canApply: false, canDiscard: false });

    expect(text('session-state')).toBe('Applied');
    expect(button('session-apply').disabled).toBe(true);
  });

  it('sends Apply, Discard all and Changes', () => {
    const calls = show(ACTIVE);

    button('session-apply').click();
    button('session-discard').click();
    button('session-changes').click();

    expect(calls.apply).toHaveBeenCalledOnce();
    expect(calls.discard).toHaveBeenCalledOnce();
    expect(calls.changes).toHaveBeenCalledOnce();
  });

  it('uses the singular for one change in one file', () => {
    show({ ...ACTIVE, changes: 1, files: 1 });

    expect(text('session-count')).toBe('1 change · 1 file');
  });

  it('warns about files that hold the work of the user', () => {
    show({ ...ACTIVE, dirty: ['src/a.svelte'] });

    expect(text('session-dirty')).toBe('1 file with your own changes');
  });

  it('offers only Changes outside a git repository', () => {
    show({ state: SessionState.Off, label: 'No git', branch: null, changes: 0, files: 0, dirty: [], canApply: false, canDiscard: false });

    expect(document.querySelector('[data-testid="session-apply"]')).toBeNull();
    expect(button('session-changes')).toBeTruthy();
    expect(text('session-state')).toBe('No git');
  });

  it('renders nothing before the host answers', () => {
    show(null);

    expect(document.querySelector('[data-testid="session-bar"]')).toBeNull();
  });
});
