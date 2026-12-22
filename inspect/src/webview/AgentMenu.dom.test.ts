import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentDef } from '../agents/agent-def';
import { App, Scope, type FoundView } from '../agents/agent-import/found';
import { AgentState } from '../agents/agent-state';
import type { ChatRow } from '../messages';
import AgentRail from './AgentRail.svelte';
import Harness from './AgentMenuHarness.test.svelte';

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
const control = (slug: string, name: 'agent-eye' | 'agent-power') => rowOf(slug).querySelector(`[data-testid="${name}"]`) as HTMLButtonElement;
const press = (slug: string, name: 'agent-eye' | 'agent-power') => control(slug, name).click();
const toImport = async () => {
  id('agent-import-open')!.click();
  await vi.waitFor(() => expect(id('agent-menu-import')).not.toBeNull());
};
const key = (name: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));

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
  it('lists the sidebar first, then hidden, then off', async () => {
    rail({ defs: [def('cy', AgentState.Off), def('bo', AgentState.Hidden), def('ana')] });
    await open();

    expect(all('agent-menu-row').map((each) => [each.dataset.slug, each.dataset.state])).toEqual([['ana', 'active'], ['bo', 'hidden'], ['cy', 'off']]);
    expect(all('agent-menu-group').map((each) => each.textContent)).toEqual(['Hidden', 'Off']);
    expect(rowOf('ana').textContent).toContain('ana does things');
  });

  it('shows no group label when every agent is in the sidebar', async () => {
    rail({ defs: [def('ana'), def('bo')] });
    await open();

    expect(all('agent-menu-group')).toEqual([]);
  });

  it('opens the chat of a hidden agent from its name', async () => {
    const { onpick } = rail();
    await open();

    (rowOf('bo').querySelector('[data-testid="agent-menu-open"]') as HTMLElement).click();

    expect(onpick).toHaveBeenCalledWith(expect.objectContaining({ slug: 'bo' }));
  });

  it('hides and shows in the sidebar with the eye', async () => {
    const { onstate } = rail();
    await open();

    press('ana', 'agent-eye');
    press('bo', 'agent-eye');

    expect(onstate).toHaveBeenNthCalledWith(1, 'ana', AgentState.Hidden);
    expect(onstate).toHaveBeenNthCalledWith(2, 'bo', AgentState.Active);
  });

  it('names the controls for a screen reader and says if the switch is on', async () => {
    rail({ defs: [def('ana'), def('cy', AgentState.Off)] });
    await open();

    expect(control('ana', 'agent-eye').getAttribute('aria-label')).toBe('Hide from sidebar: ANA');
    expect(control('ana', 'agent-power').getAttribute('aria-checked')).toBe('true');
    expect(control('cy', 'agent-power').getAttribute('aria-label')).toBe('Turn on: CY');
    expect(control('cy', 'agent-power').getAttribute('aria-checked')).toBe('false');
  });

  it('leaves the eye dead on an agent that is Off', async () => {
    const { onstate } = rail({ defs: [def('cy', AgentState.Off)] });
    await open();

    press('cy', 'agent-eye');

    expect(control('cy', 'agent-eye').disabled).toBe(true);
    expect(onstate).not.toHaveBeenCalled();
  });

  it('turns an idle agent Off at once, and an Off one back on', async () => {
    const { onstate } = rail({ defs: [def('ana'), def('cy', AgentState.Off)] });
    await open();

    press('ana', 'agent-power');
    press('cy', 'agent-power');

    expect(onstate).toHaveBeenNthCalledWith(1, 'ana', AgentState.Off);
    expect(onstate).toHaveBeenNthCalledWith(2, 'cy', AgentState.Active);
  });

  it('says what is still working before turning an agent Off, and waits for the click', async () => {
    const chats = [{ id: 'c1', agent: 'claude', slug: 'ana', title: 't', updatedAt: 1, running: true, queued: 1 }] as ChatRow[];
    const { onstate } = rail({ chats });
    await open();

    press('ana', 'agent-power');
    flushSync();

    expect(onstate).not.toHaveBeenCalled();
    expect(id('agent-off-warning')?.textContent).toBe('Working now, 1 queued. Turn off after this reply?');
    id('agent-off-confirm')!.click();
    expect(onstate).toHaveBeenCalledWith('ana', AgentState.Off);
  });

  it('keeps the agent on when the question is cancelled', async () => {
    const chats = [{ id: 'c1', agent: 'claude', slug: 'ana', title: 't', updatedAt: 1, running: true }] as ChatRow[];
    const { onstate } = rail({ chats });
    await open();

    press('ana', 'agent-power');
    flushSync();
    id('agent-off-cancel')!.click();
    flushSync();

    expect(onstate).not.toHaveBeenCalled();
    expect(id('agent-off-warning')).toBeNull();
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

  it('moves between agents with the arrows', async () => {
    rail({ defs: [def('ana'), def('bo')], found: [] });
    await open();
    (rowOf('ana').querySelector('[data-nav]') as HTMLElement).focus();

    key('ArrowDown');

    expect(document.activeElement).toBe(rowOf('bo').querySelector('[data-nav]'));
  });
});

describe('to import', () => {
  it('says where the agents come from and how many there are', async () => {
    rail();
    await open();

    expect(id('agent-import-open')?.textContent).toContain('Import from Claude Code');
    expect(id('agent-import-count')?.textContent).toBe('2');
    expect(id('agent-menu-import')).toBeNull();
  });

  it('has no import row when nothing was found', async () => {
    rail({ found: [] });
    await open();

    expect(id('agent-import-open')).toBeNull();
  });

  it('lists the found agents in a second view and goes back with Escape', async () => {
    rail();
    await open();

    await toImport();
    expect(all('agent-import-row').map((each) => each.dataset.ref)).toEqual(['reviewer.md', 'planner.md']);

    key('Escape');
    await vi.waitFor(() => expect(id('agent-menu-yours')).not.toBeNull());
    expect(id('agent-menu-popover')).not.toBeNull();
  });

  it('shows the instructions, model and tools of an agent before importing', async () => {
    const { onimport } = rail();
    await open();
    await toImport();

    all('agent-import-review')[0].click();
    await vi.waitFor(() => expect(id('agent-import-prompt')).not.toBeNull());

    expect(id('agent-import-prompt')?.dataset.raw).toBe('You are reviewer.\nBe careful.');
    expect(id('agent-import-prompt')?.textContent).toContain('Be careful.');
    expect(id('agent-import-detail')?.textContent).toContain('opus');
    expect(id('agent-import-detail')?.textContent).toContain('Read, Grep');
    expect(onimport).not.toHaveBeenCalled();
  });

  it('imports or ignores the agent under review', async () => {
    const { onimport, onskipimport } = rail();
    await open();
    await toImport();
    all('agent-import-review')[0].click();
    await vi.waitFor(() => expect(id('agent-import-prompt')).not.toBeNull());

    id('agent-import-add')!.click();
    expect(onimport).toHaveBeenCalledWith(['reviewer.md']);

    await vi.waitFor(() => expect(id('agent-menu-import')).not.toBeNull());
    all('agent-import-review')[1].click();
    await vi.waitFor(() => expect(id('agent-import-prompt')).not.toBeNull());
    id('agent-import-ignore')!.click();

    expect(onskipimport).toHaveBeenCalledWith(['planner.md']);
  });

  it('imports one agent from its row without opening it', async () => {
    const { onimport } = rail();
    await open();
    await toImport();

    all('agent-import-add')[1].click();

    expect(onimport).toHaveBeenCalledWith(['planner.md']);
  });

  it('imports or ignores all of them', async () => {
    const { onimport, onskipimport } = rail();
    await open();
    await toImport();

    id('agent-import-add-all')!.click();
    id('agent-import-ignore-all')!.click();

    expect(onimport).toHaveBeenCalledWith(['reviewer.md', 'planner.md']);
    expect(onskipimport).toHaveBeenCalledWith(['reviewer.md', 'planner.md']);
  });

  it('finds an ignored agent again', async () => {
    const { onrestore } = rail({ found: [], ignored: [row('helper')] });
    await open();
    await toImport();

    expect(id('agent-ignored-toggle')?.textContent).toContain('Ignored (1)');
    id('agent-ignored-toggle')!.click();
    flushSync();
    id('agent-import-restore')!.click();

    expect(onrestore).toHaveBeenCalledWith(['helper.md']);
  });

  it('never imports on its own', async () => {
    const { onimport } = rail();
    await open();
    await toImport();

    expect(onimport).not.toHaveBeenCalled();
  });
});

describe('a row that changes state', () => {
  const slugs = () => all('agent-menu-row').map((each) => each.dataset.slug);

  it('stays in place while the pointer is on it, then moves to its group', async () => {
    mounted = mount(Harness, { target: document.body, props: { start: [def('ana'), def('bo'), def('cy')] } });
    flushSync();
    await open();

    press('ana', 'agent-eye');
    flushSync();
    expect(rowOf('ana').dataset.state).toBe('hidden');
    expect(slugs()).toEqual(['ana', 'bo', 'cy']);

    rowOf('bo').closest('li')!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    flushSync();
    expect(slugs()).toEqual(['bo', 'cy', 'ana']);
  });

  it('moves when the pointer leaves the list', async () => {
    mounted = mount(Harness, { target: document.body, props: { start: [def('ana'), def('bo')] } });
    flushSync();
    await open();

    press('ana', 'agent-power');
    flushSync();
    expect(slugs()).toEqual(['ana', 'bo']);

    id('agent-menu-yours')!.dispatchEvent(new MouseEvent('pointerleave'));
    flushSync();
    expect(slugs()).toEqual(['bo', 'ana']);
  });
});
