vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const agent = (id: string, label: string, installed = true) => ({ id, label, installed, install: 'npm i -g x' }) as never;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  Object.assign(ai, { agent: null, agents: [], items: [], chat: null, state: AiState.Idle });
});

const open = (tohost = vi.fn()) => {
  Object.assign(ai, { agents: [agent('claude', 'Claude Code'), agent('codex', 'Codex'), agent('grok', 'Grok Build', false)], agent: 'claude', state: AiState.Ready, chat: 'c1' });
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();
  (document.querySelector('[data-testid="ai-agent"]') as HTMLButtonElement).click();
  flushSync();

  return tohost;
};

describe('the provider picker', () => {
  it('shows each provider logo, installed or not', () => {
    open();

    const options = [...document.querySelectorAll('[data-testid="ai-agent-option"], [data-testid="ai-agent-missing"]')];
    expect(options).toHaveLength(3);
    options.forEach((row) => {
      expect(row.querySelector('svg.glyph')).not.toBeNull();
      expect(row.querySelector('[data-testid="agent-avatar"]')).toBeNull();
    });
  });

  it('switches the chat that already has messages instead of starting a blank one', () => {
    ai.items = [{ kind: ItemKind.User, text: 'hi', context: null }];
    const tohost = open();

    (document.querySelector('[data-agent="codex"]') as HTMLButtonElement).click();

    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiSwitch, agent: 'codex', chat: 'c1' }));
  });

  it('starts a new chat when the current one is empty', () => {
    const tohost = open();

    (document.querySelector('[data-agent="codex"]') as HTMLButtonElement).click();
    flushSync();

    expect(document.querySelector('[data-testid="overlay-name"]')?.textContent).toBe('Codex');
    expect(tohost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart, agent: 'codex' }));
  });
});

describe('a switched chat on screen', () => {
  it('never shows the handoff header or the selection block', () => {
    const selection = ['Feega selection', 'source: src/a.svelte:1:1', 'selector: h1.title', 'page: /'].join('\n');
    ai.items = [
      { kind: ItemKind.User, text: 'Make the heading smaller', context: selection },
      { kind: ItemKind.Agent, text: 'Done.' },
      { kind: ItemKind.Note, text: 'Switched to Codex' },
      { kind: ItemKind.User, text: 'And bolder', context: selection },
      { kind: ItemKind.Agent, text: 'Bolder now.' }
    ];
    open();
    (document.querySelector('[data-agent="codex"]') as HTMLButtonElement).click();
    flushSync();

    const shown = document.body.textContent ?? '';
    expect(shown).toContain('Switched to Codex');
    expect(shown).toContain('Bolder now.');
    expect(shown).not.toContain('This chat continues');
    expect(shown).not.toContain('Feega selection');
  });
});

describe('the chat header', () => {
  it('floats history left and the agent chip in the middle, without the provider', () => {
    open();

    const header = document.querySelector('header')!;
    expect(header.querySelector('[data-testid="ai-agent"]')).toBeNull();
    expect(header.querySelector('[data-testid="ai-history"]')).not.toBeNull();
    const chip = header.querySelector('[data-testid="ai-agent-chip"]')!;
    expect(chip.querySelector('[data-testid="agent-avatar"]')).not.toBeNull();
    expect(chip.querySelector('[data-testid="overlay-name"]')).not.toBeNull();
    expect(chip.classList.contains('float')).toBe(true);
  });

  it('puts the provider logo with its dot and chevron in the input box', () => {
    open();

    const trigger = document.querySelector('.send [data-testid="ai-agent"]')!;
    expect(trigger.querySelector('svg.glyph')?.getAttribute('width')).toBe('16');
    expect(trigger.querySelector('svg.lucide-chevron-down')?.getAttribute('width')).toBe('10');
    expect(trigger.querySelector('[data-testid="ai-state"]')).not.toBeNull();
  });
});
