import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentDef } from '../agents/agent-def';
import { App, Scope, type FoundView } from '../agents/agent-import/found';
import { AgentState } from '../agents/agent-state';
import type { ChatRow } from '../messages';
import AgentRail from './AgentRail.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const def = (slug: string, state?: AgentState): AgentDef => ({ slug, name: slug.toUpperCase(), role: `${slug} does things`, provider: 'claude', instructions: 'x', ...(state && { state }) });

const row = (name: string, scope = Scope.Repo): FoundView => ({ ref: `${name}.md`, app: App.ClaudeCode, appLabel: 'Claude Code', scope, name, description: `${name} does things`, prompt: `You are ${name}.\nBe careful.`, model: 'opus', tools: ['Read', 'Grep'] });

const FOUND = [row('reviewer'), row('planner')];

type Setup = { defs?: AgentDef[]; found?: FoundView[]; ignored?: FoundView[]; chats?: ChatRow[]; needsReply?: string | null };

const rail = ({ defs = [def('ana'), def('bo', AgentState.Hidden)], found = FOUND, ignored = [], chats = [], needsReply = null }: Setup = {}) => {
  const calls = { onimport: vi.fn(), onskipimport: vi.fn(), onrestore: vi.fn(), onstate: vi.fn(), onpick: vi.fn() };
  mounted = mount(AgentRail, { target: document.body, props: { defs, chats, unread: {}, waiting: needsReply ? [needsReply] : [], current: null, onedit: vi.fn(), onchat: vi.fn(), onnew: vi.fn(), onall: vi.fn(), found, ignored, ...calls } });
  flushSync();

  return calls;
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLElement | null;
const all = (name: string) => [...document.querySelectorAll(`[data-testid="${name}"]`)] as HTMLElement[];
const open = async () => {
  id('rail-agent-more')!.click();
  await vi.waitFor(() => expect(id('agent-menu-popover')).not.toBeNull());
};
const rowOf = (slug: string) => document.querySelector(`[data-testid="agent-menu-row"][data-slug="${slug}"]`) as HTMLElement;
const pressIn = (slug: string, state: AgentState) => (rowOf(slug).querySelector(`[data-testid="agent-state-${state}"]`) as HTMLElement).click();

describe('the more button', () => {
  it('sits between the last face and the plus', () => {
    rail();

    expect(id('rail-agent-more')!.compareDocumentPosition(id('rail-agent-new')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(all('rail-agent').at(-1)!.compareDocumentPosition(id('rail-agent-more')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('carries the count of agents found', () => {
    rail();

    expect(id('agent-import-badge')?.textContent).toBe('2');
  });

  it('shows a dot when a hidden agent needs the answer', () => {
    rail({ found: [], needsReply: 'bo' });

    expect(id('agent-more-dot')).not.toBeNull();
  });

  it('shows no dot when the agent that waits is in the rail', () => {
    rail({ found: [], needsReply: 'ana' });

    expect(id('agent-more-dot')).toBeNull();
  });
});

describe('the rail', () => {
  it('shows Active agents and leaves out Hidden and Off ones', () => {
    rail({ defs: [def('ana'), def('bo', AgentState.Hidden), def('cy', AgentState.Off)] });

    expect(all('rail-agent').map((each) => each.dataset.slug)).toEqual(['ana']);
  });
});

describe('your agents', () => {
  it('lists every agent with its state, hidden and off ones too', async () => {
    rail({ defs: [def('ana'), def('bo', AgentState.Hidden), def('cy', AgentState.Off)] });
    await open();

    expect(all('agent-menu-row').map((each) => [each.dataset.slug, each.dataset.state])).toEqual([['ana', 'active'], ['bo', 'hidden'], ['cy', 'off']]);
    expect(rowOf('ana').textContent).toContain('ana does things');
    expect(rowOf('ana').textContent).toContain('Made in Feega');
  });

  it('opens the chat of a hidden agent from its name', async () => {
    const { onpick } = rail();
    await open();

    (rowOf('bo').querySelector('[data-testid="agent-menu-open"]') as HTMLElement).click();

    expect(onpick).toHaveBeenCalledWith(expect.objectContaining({ slug: 'bo' }));
  });

  it('changes the state', async () => {
    const { onstate } = rail();
    await open();

    pressIn('ana', AgentState.Hidden);

    expect(onstate).toHaveBeenCalledWith('ana', AgentState.Hidden);
  });

  it('turns an idle agent Off at once', async () => {
    const { onstate } = rail();
    await open();

    pressIn('ana', AgentState.Off);

    expect(onstate).toHaveBeenCalledWith('ana', AgentState.Off);
  });

  it('says what is still working before turning an agent Off, and waits for the click', async () => {
    const chats = [{ id: 'c1', agent: 'claude', slug: 'ana', title: 't', updatedAt: 1, running: true, queued: 1 }] as ChatRow[];
    const { onstate } = rail({ chats });
    await open();

    pressIn('ana', AgentState.Off);

    flushSync();

    expect(onstate).not.toHaveBeenCalled();
    expect(id('agent-off-warning')?.textContent).toContain('1 queued message');
    id('agent-off-confirm')!.click();
    expect(onstate).toHaveBeenCalledWith('ana', AgentState.Off);
  });

  it('shows a search field only past ten agents', async () => {
    rail({ defs: [def('ana')], found: [] });
    await open();
    expect(id('agent-menu-search')).toBeNull();
    unmount(mounted!);
    document.body.innerHTML = '';

    rail({ defs: Array.from({ length: 11 }, (_, at) => def(`agent-${at}`)), found: [] });
    await open();

    expect(id('agent-menu-search')).not.toBeNull();
  });
});

describe('to import', () => {
  it('shows the instructions, model and tools of an agent before importing', async () => {
    const { onimport } = rail();
    await open();

    all('agent-import-review')[0].click();
    flushSync();

    expect(id('agent-import-prompt')?.textContent).toBe('You are reviewer.\nBe careful.');
    expect(id('agent-import-detail')?.textContent).toContain('opus');
    expect(id('agent-import-detail')?.textContent).toContain('Read, Grep');
    expect(onimport).not.toHaveBeenCalled();
  });

  it('imports or ignores one agent', async () => {
    const { onimport, onskipimport } = rail();
    await open();

    all('agent-import-add')[0].click();
    all('agent-import-ignore')[1].click();

    expect(onimport).toHaveBeenCalledWith(['reviewer.md']);
    expect(onskipimport).toHaveBeenCalledWith(['planner.md']);
  });

  it('imports or ignores all of them', async () => {
    const { onimport, onskipimport } = rail();
    await open();

    id('agent-import-add-all')!.click();
    id('agent-import-ignore-all')!.click();

    expect(onimport).toHaveBeenCalledWith(['reviewer.md', 'planner.md']);
    expect(onskipimport).toHaveBeenCalledWith(['reviewer.md', 'planner.md']);
  });

  it('finds an ignored agent again', async () => {
    const { onrestore } = rail({ found: [], ignored: [row('helper')] });
    await open();

    id('agent-ignored-toggle')!.click();
    flushSync();
    id('agent-import-restore')!.click();

    expect(onrestore).toHaveBeenCalledWith(['helper.md']);
  });

  it('never imports on its own', async () => {
    const { onimport } = rail();
    await open();

    expect(onimport).not.toHaveBeenCalled();
  });
});
