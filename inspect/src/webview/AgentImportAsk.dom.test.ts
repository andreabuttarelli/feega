import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, Scope, type FoundView } from '../agents/agent-import/found';
import AgentImportAsk from './AgentImportAsk.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const row = (name: string, appLabel: string): FoundView => ({ ref: `${name}.md`, app: App.ClaudeCode, appLabel, scope: Scope.Repo, name, description: '' });

const FOUND = [row('reviewer', 'Claude Code'), row('auditor', 'Codex'), row('planner', 'Claude Code')];

const ask = (props: { found?: FoundView[]; asked?: boolean; blocked?: boolean; aside?: number } = {}) => {
  const calls = { onadd: vi.fn(), onignore: vi.fn(), onlater: vi.fn() };
  mounted = mount(AgentImportAsk, { target: document.body, props: { found: FOUND, asked: false, ...props, ...calls } });
  flushSync();

  return calls;
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLButtonElement | null;

describe('the import question', () => {
  it('keeps clear of the right bar', () => {
    ask({ aside: 320 });

    expect(id('agent-import-ask')?.style.getPropertyValue('--aside')).toBe('320px');
  });

  it('names the apps the agents come from and asks once', () => {
    ask();

    expect(id('agent-import-ask')?.textContent).toContain('We found agents from Claude Code and Codex');
    expect(id('agent-import-ask')?.textContent).not.toContain('1/1');
  });

  it('stays away when nothing was found, when it was answered, or when another card is up', () => {
    ask({ found: [] });
    expect(id('agent-import-ask')).toBeNull();
    unmount(mounted!);
    ask({ asked: true });
    expect(id('agent-import-ask')).toBeNull();
    unmount(mounted!);
    ask({ blocked: true });
    expect(id('agent-import-ask')).toBeNull();
  });

  it('adds everything, ignores everything or decides later', () => {
    const { onadd, onignore, onlater } = ask();

    id('agent-import-ask-all')!.click();
    id('agent-import-ask-ignore')!.click();
    id('agent-import-ask-later')!.click();

    expect(onadd).toHaveBeenCalledWith(FOUND.map((each) => each.ref));
    expect(onignore).toHaveBeenCalledWith(FOUND.map((each) => each.ref));
    expect(onlater).toHaveBeenCalled();
  });
});
