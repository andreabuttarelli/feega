vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatDetail } from '../chat-detail';
import { AiState } from '../messages';
import { ToolStatus } from '../host/ai/agent-session';
import { ItemKind, PeerKind, type Item } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';
import { chatDetail } from './chat-detail.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const edit = { id: 't1', title: 'Edit +page.svelte', kind: 'edit', status: ToolStatus.Running, diffs: [{ path: 'src/routes/+page.svelte', before: 'a', after: 'b' }] };
const read = { id: 't2', title: 'Read app.css', kind: 'read', status: ToolStatus.Done, diffs: [] };
const asked = { id: 'p1', title: 'Run npm test', kind: 'execute', status: ToolStatus.Running, diffs: [] };

const conversation: Item[] = [
  { kind: ItemKind.User, text: 'Tighten the hero', context: null },
  { kind: ItemKind.Peer, from: { slug: 'copy-editor', name: 'Copy Editor', provider: 'claude' }, peer: PeerKind.Reply, text: 'Shorter headline works' },
  { kind: ItemKind.Tool, tool: read },
  { kind: ItemKind.Tool, tool: edit },
  { kind: ItemKind.Agent, text: 'Done, the hero is tighter.' },
  { kind: ItemKind.Permission, id: 'p1', tool: asked, options: [{ id: 'y', name: 'Allow', allows: true }] },
  { kind: ItemKind.Error, text: 'Agent stopped' }
];

const withoutQuestion = conversation.filter((item) => item.kind !== ItemKind.Permission);

const open = (level: ChatDetail, state = AiState.Ready, items = conversation) => {
  chatDetail.level = level;
  ai.items = items;
  ai.state = state;
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null } });
  flushSync();
};

const all = (id: string) => [...document.querySelectorAll(`[data-testid="${id}"]`)];

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.items = [];
  ai.state = AiState.Idle;
  chatDetail.level = ChatDetail.Conversation;
});

describe('Conversation level, the default', () => {
  it('is the level a fresh editor starts at', () => {
    expect(chatDetail.level).toBe(ChatDetail.Conversation);
  });

  it('hides tool rows and shows messages, permission prompts and errors', () => {
    open(ChatDetail.Conversation);

    expect(all('ai-tool')).toHaveLength(0);
    expect(document.body.textContent).toContain('Tighten the hero');
    expect(document.body.textContent).toContain('Done, the hero is tighter.');
    expect(all('ai-permission')).toHaveLength(1);
    expect(document.querySelector('.error')?.textContent).toBe('Agent stopped');
    expect(all('ai-peer')).toHaveLength(1);
  });

  it('shows one activity line while the agent works, and none when it is idle', () => {
    open(ChatDetail.Conversation, AiState.Busy, withoutQuestion);

    expect(all('ai-activity')).toHaveLength(1);
    expect(all('ai-activity')[0].textContent?.trim()).toBe('Editing +page.svelte…');
    expect(all('ai-thinking')).toHaveLength(0);
  });

  it('blinks a green dot in the header while the agent works, and not when idle', () => {
    open(ChatDetail.Conversation, AiState.Busy);
    expect(document.querySelector('[data-testid="ai-agent"] [data-testid="working-dot"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="ai-agent"] [data-testid="ai-state"]')).toBeNull();
  });

  it('shows no working dot in the header when the agent is idle', () => {
    open(ChatDetail.Conversation);

    expect(document.querySelector('[data-testid="ai-agent"] [data-testid="working-dot"]')).toBeNull();
    expect(document.querySelector('[data-testid="ai-agent"] [data-testid="ai-state"]')).not.toBeNull();
  });

  it('shows no activity line when the agent is idle', () => {
    open(ChatDetail.Conversation);

    expect(all('ai-activity')).toHaveLength(0);
  });

  it('offers one chip for the files changed, that opens the diff', () => {
    open(ChatDetail.Conversation);
    const chip = all('ai-changed')[0] as HTMLButtonElement;

    expect(chip.textContent).toContain('Changed 1 file');
    expect(document.querySelector('.diff')).toBeNull();

    chip.click();
    flushSync();

    expect(document.querySelector('.diff .path')?.textContent).toBe('src/routes/+page.svelte');
  });
});

describe('Steps level', () => {
  it('shows each tool call as a collapsed one-line row without output', () => {
    open(ChatDetail.Steps);

    const rows = all('ai-tool');
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.querySelector('.tool-title')?.textContent)).toEqual(['Read app.css', 'Edit +page.svelte']);
    expect(rows.every((row) => !(row as HTMLDetailsElement).open)).toBe(true);
    expect(document.querySelector('.diff')).toBeNull();
    expect(all('ai-activity')).toHaveLength(0);
    expect(all('ai-changed')).toHaveLength(0);
  });
});

describe('Full level', () => {
  it('shows every item with its output, as before', () => {
    open(ChatDetail.Full);

    expect(all('ai-tool')).toHaveLength(2);
    expect(document.querySelector('.diff .path')?.textContent).toBe('src/routes/+page.svelte');
    expect(all('ai-activity')).toHaveLength(0);
    expect(all('ai-changed')).toHaveLength(0);
  });
});
