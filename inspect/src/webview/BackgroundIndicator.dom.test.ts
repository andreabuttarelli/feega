import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToHost } from '../messages';
import { RunStatus } from '../host/agent-runs/run-view';
import BackgroundIndicator from './BackgroundIndicator.svelte';
import { Placement } from './background-kinds';
import { background, backgroundPorts } from './background.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const reset = () => {
  ai.subagents = [];
  ai.runs = [];
  ai.chats = [];
  ai.chat = null;
  background.routines = [];
  background.awake = null;
};

beforeEach(reset);

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  reset();
});

const show = (placement = Placement.Chat) => {
  mounted = mount(BackgroundIndicator, { target: document.body, props: { placement } });
  flushSync();
};

const indicator = () => document.querySelector('[data-testid="background-indicator"]') as HTMLElement | null;

const opened = async () => {
  indicator()!.click();
  flushSync();
  await vi.waitFor(() => expect(document.querySelector('[data-testid="background-menu"]')).not.toBeNull());
};

const rows = () => [...document.querySelectorAll('[data-testid="background-row"]')] as HTMLElement[];

const line = () => document.querySelector('[data-testid="background-indicator"]')!.textContent!.trim();

const everything = () => {
  ai.chats = [
    { id: 'c1', agent: 'claude' as never, slug: null, title: 'Fix the hero', updatedAt: 1, running: true },
    { id: 'c2', agent: 'claude' as never, slug: 'copy', title: 'Rewrite footer', updatedAt: 2, running: true, last: 'Editing footer.svelte' }
  ];
  ai.chat = 'c1';
  ai.subagents = [{ id: 's1', chat: 'c1', name: 'Audit headings', startedAt: Date.now() - 3000, status: 'Read app.css' }];
  ai.runs = [{ id: 'r1', chat: null, agent: 'claude', branch: 'feega/r1', prompt: 'Tighten pricing', status: RunStatus.Working, summary: '', plan: [], files: [], conflicts: [], note: null, pr: null }];
  background.routines = [{ id: 'seo', name: 'Weekly SEO', enabled: true, trigger: 'Every Monday', agent: 'growth', scope: ['/'], next: null, runsToday: 0, runsPerDay: 1, hook: null, needsHost: false, history: [], running: true }];
};

describe('the background agents indicator', () => {
  it('is hidden when nothing works in the background', () => {
    show();

    expect(indicator()).toBeNull();
  });

  it('counts every kind in one number and lists each in the popover', async () => {
    everything();
    show();

    expect(line()).toBe('4 agents working');
    await opened();

    expect(rows().map((row) => row.dataset.kind).sort()).toEqual(['routine', 'run', 'subagent', 'team']);
    expect(rows().find((row) => row.dataset.kind === 'subagent')!.textContent).toContain('Read app.css');
  });

  it('says subagents when only subagents work, in the singular for one', () => {
    ai.subagents = [{ id: 's1', chat: 'c1', name: 'Audit', startedAt: 1, status: 'Read' }];
    show();
    expect(line()).toBe('1 subagent working');

    unmount(mounted!);
    ai.subagents = [1, 2, 3, 4, 5].map((n) => ({ id: `s${n}`, chat: 'c1', name: `Audit ${n}`, startedAt: 1, status: 'Read' }));
    show();
    expect(line()).toBe('5 subagents working');
  });

  it('is a plain text line in the chat and a badge in the rail', () => {
    everything();
    show();
    expect(indicator()!.getAttribute('data-placement')).toBe('chat');
    expect(indicator()!.querySelector('[data-testid="background-count"]')).toBeNull();

    unmount(mounted!);
    show(Placement.Rail);
    expect(indicator()!.querySelector('[data-testid="background-count"]')!.textContent).toBe('4');
  });

  it('says in its details that it keeps the computer awake, only while it does', async () => {
    everything();
    show();
    await opened();

    expect(document.querySelector('[data-testid="background-awake"]')).toBeNull();

    background.awake = 'Mac';
    flushSync();

    expect(document.querySelector('[data-testid="background-awake"]')!.textContent).toBe('Keeping your Mac awake');
  });

  it('offers Stop only where the host can stop the work', async () => {
    everything();
    show();
    await opened();

    expect(rows().filter((row) => row.querySelector('[data-testid="background-stop"]')).map((row) => row.dataset.kind).sort()).toEqual(['run', 'team']);
  });

  it('stops a team agent by cancelling its chat and a run by rejecting it', async () => {
    everything();
    const send = vi.fn();
    backgroundPorts.send = send;
    show();
    await opened();

    (rows().find((row) => row.dataset.kind === 'team')!.querySelector('[data-testid="background-stop"]') as HTMLElement).click();
    (rows().find((row) => row.dataset.kind === 'run')!.querySelector('[data-testid="background-stop"]') as HTMLElement).click();

    expect(send.mock.calls.map(([message]) => message)).toEqual([{ kind: ToHost.AiCancel, chat: 'c2' }, { kind: ToHost.AgentRunReject, id: 'r1' }]);
  });

  it('opens the item when its row is clicked', async () => {
    everything();
    const shown = vi.fn();
    backgroundPorts.show = shown;
    show();
    await opened();

    (rows().find((row) => row.dataset.kind === 'subagent')!.querySelector('[data-testid="background-open"]') as HTMLElement).click();

    expect(shown).toHaveBeenCalledWith(expect.objectContaining({ kind: 'subagent', chat: 'c1' }));
  });

  it('drops back to hidden when the last one finishes', () => {
    everything();
    show();

    ai.subagents = [];
    ai.runs = [];
    background.routines = [];
    ai.chats = [];
    flushSync();

    expect(indicator()).toBeNull();
  });
});
