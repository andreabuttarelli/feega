import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, Scope, type FoundView } from '../agents/agent-import/found';
import AgentRail from './AgentRail.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const row = (name: string, appLabel: string, scope = Scope.Repo): FoundView => ({ ref: `${name}.md`, app: App.ClaudeCode, appLabel, scope, name, description: `${name} does things` });

const FOUND = [row('reviewer', 'Claude Code'), row('planner', 'Claude Code'), row('auditor', 'Codex'), row('verifier', 'Cursor'), row('helper', 'Goose', Scope.User)];

const menu = (found = FOUND) => {
  const calls = { onimport: vi.fn(), onskipimport: vi.fn() };
  mounted = mount(AgentRail, { target: document.body, props: { defs: [], chats: [], unread: {}, needsReply: null, current: null, onpick: vi.fn(), onedit: vi.fn(), onchat: vi.fn(), onpin: vi.fn(), onnew: vi.fn(), onall: vi.fn(), found, ...calls } });
  flushSync();

  return { onadd: calls.onimport, onignore: calls.onskipimport };
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLElement | null;
const all = (name: string) => [...document.querySelectorAll(`[data-testid="${name}"]`)] as HTMLElement[];
const open = async () => {
  id('rail-agent-import')!.click();
  await vi.waitFor(() => expect(id('agent-import-popover')).not.toBeNull());
};

describe('the found agents in the rail', () => {
  it('sits right before the plus', () => {
    menu();

    expect(id('rail-agent-new')!.compareDocumentPosition(id('rail-agent-import')!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('is hidden when nothing is new', () => {
    menu([]);

    expect(id('rail-agent-import')).toBeNull();
  });

  it('shows up to four bot avatars and how many are new', () => {
    menu();

    expect(all('agent-import-avatar')).toHaveLength(4);
    expect(id('agent-import-badge')?.textContent).toBe('5');
  });

  it('lists each agent with its source app, grouped by repo and machine', async () => {
    menu();
    await open();

    expect(id('agent-import-title')?.textContent).toBe('Found 5 agents');
    expect(all('agent-import-row').map((each) => each.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Codex'), expect.stringContaining('Goose')]));
    expect(document.body.textContent).toContain('In this repo');
    expect(document.body.textContent).toContain('On this machine');
  });

  it('adds or ignores one agent', async () => {
    const { onadd, onignore } = menu();
    await open();

    (all('agent-import-add')[0]).click();
    (all('agent-import-ignore')[1]).click();

    expect(onadd).toHaveBeenCalledWith(['reviewer.md']);
    expect(onignore).toHaveBeenCalledWith(['planner.md']);
  });

  it('adds or ignores all of them', async () => {
    const { onadd, onignore } = menu();
    await open();

    id('agent-import-add-all')!.click();
    id('agent-import-ignore-all')!.click();

    expect(onadd).toHaveBeenCalledWith(FOUND.map((each) => each.ref));
    expect(onignore).toHaveBeenCalledWith(FOUND.map((each) => each.ref));
  });
});
