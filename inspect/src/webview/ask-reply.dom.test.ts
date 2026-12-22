vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, ToView, type HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai, aiHeard, aiRun, chatState, forget, type ChatState } from './ai-state.svelte';

const SELECTION = 'page: /\nsource: src/Hero.svelte:3:1\nselector: h1.title';
const OPEN_CHAT = 'chat-open';
const NEW_CHAT = 'chat-new';
const REPLY = 'Made the title rounder.';

let mounted: ReturnType<typeof mount> | null = null;
let docked: ChatState | null = null;

function open(state: AiState, context: string | null = SELECTION) {
  const sent: HostMessage[] = [];
  const store = chatState();
  Object.assign(store, { chat: OPEN_CHAT, agent: 'claude', state, items: [{ kind: ItemKind.User, text: 'earlier', context: null }] });
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  const tohost = (message: HostMessage) => {
    sent.push(message);
    const request = (message as { request?: string }).request;
    if (message.kind === ToHost.AiSend && request) {
      aiHeard({ kind: ToView.AiChat, chat: NEW_CHAT, request, agent: 'claude' as never, state: AiState.Busy, items: [{ kind: ItemKind.User, text: message.text, context: null }, { kind: ItemKind.Agent, text: REPLY } as never], modes: [], mode: null, configs: [] });
    }
  };
  docked = store;
  mounted = mount(AiPanel, { target: document.body, props: { context, tohost, capture: async () => null, store, slug: 'designer' } });
  flushSync();

  return { store, sent };
}

function say(text: string) {
  const input = document.querySelector<HTMLTextAreaElement>('[data-testid="ai-input"]')!;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  flushSync();
}

const sentOf = (sent: HostMessage[]) => sent.filter((m): m is Extract<HostMessage, { kind: ToHost.AiSend }> => m.kind === ToHost.AiSend);

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  docked && forget(docked);
  document.body.innerHTML = '';
  ai.agents = [];
  ai.chats = [];
  ai.run = false;
  ai.runContext = null;
});

describe('Ask agent from a selection', () => {
  it('goes on in the open chat when it is idle', () => {
    const { sent } = open(AiState.Ready);
    aiRun('', [], SELECTION);
    flushSync();

    say('make it rounder');

    const [message] = sentOf(sent);
    expect(message.chat).toBe(OPEN_CHAT);
    expect(message.run).toBeUndefined();
  });

  it('starts a new chat for the same agent when the open one is busy, and shows it', () => {
    const { sent, store } = open(AiState.Busy);
    aiRun('', [], SELECTION);
    flushSync();

    say('make it rounder');

    const [message] = sentOf(sent);
    expect(message.run).toBe('claude');
    expect(message.slug).toBe('designer');
    expect(store.chat).toBe(NEW_CHAT);
    expect(document.body.textContent).toContain(REPLY);
  });
});

describe('Ask agent when the open chat belongs to another agent', () => {
  it('never lands there: it starts a chat for the agent asked', () => {
    const { sent } = open(AiState.Ready);
    ai.chats = [{ id: OPEN_CHAT, agent: 'claude' as never, slug: 'developer', title: 'x', updatedAt: 0, running: false }];
    aiRun('', [], SELECTION);
    flushSync();

    say('make it rounder');

    const [message] = sentOf(sent);
    expect(message.chat).toBeUndefined();
    expect(message.run).toBe('claude');
    expect(message.slug).toBe('designer');
  });
});

describe('the selection chip', () => {
  it('is gone after sending and comes back when Ask is used again', () => {
    open(AiState.Ready);
    expect(document.querySelector('[data-testid="ai-chip"]')).not.toBeNull();

    say('make it rounder');
    expect(document.querySelector('[data-testid="ai-chip"]')).toBeNull();

    aiRun('', [], SELECTION);
    flushSync();
    expect(document.querySelector('[data-testid="ai-chip"]')).not.toBeNull();
  });
});
