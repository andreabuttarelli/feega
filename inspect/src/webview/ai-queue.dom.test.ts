vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiState, ToHost, type HostMessage } from '../messages';
import { ItemKind } from '../host/ai/transcript';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

const open = (state: AiState, queue: { id: string; text: string; atNextStep?: boolean }[] = []) => {
  const tohost = vi.fn<(message: HostMessage) => void>();
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = state;
  ai.items = [{ kind: ItemKind.User, text: 'first', context: null }];
  ai.queue = queue.map((q) => ({ atNextStep: false, ...q, images: 0, files: 0 }));
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();

  return tohost;
};

const type = (text: string) => {
  const input = document.querySelector<HTMLTextAreaElement>('[data-testid="ai-input"]')!;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();

  return input;
};

const enter = (target: HTMLElement) => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  flushSync();
};

const sentOf = (tohost: ReturnType<typeof open>) => tohost.mock.calls.map(([m]) => m).filter((m) => m.kind === ToHost.AiSend);

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  ai.items = [];
  ai.queue = [];
  ai.agent = null;
  ai.agents = [];
  ai.state = AiState.Idle;
});

describe('the queued bubble', () => {
  it('says it is sending at the next step when the agent takes messages mid-turn', () => {
    open(AiState.Busy, [{ id: 'a', text: 'also the footer', atNextStep: true }]);

    expect(document.querySelector('[data-testid="ai-queued"] .queued-label')?.textContent).toBe('Sending at next step…');
  });

  it('says queued when the message waits for the turn to end', () => {
    open(AiState.Busy, [{ id: 'a', text: 'also the footer' }]);

    expect(document.querySelector('[data-testid="ai-queued"] .queued-label')?.textContent).toBe('Queued');
  });
});

describe('the composer while the agent works', () => {
  it('sends on Enter without waiting for the turn to end', () => {
    const tohost = open(AiState.Busy);

    enter(type('also make it blue'));

    expect(sentOf(tohost)).toEqual([expect.objectContaining({ text: 'also make it blue' })]);
  });

  it('does not put the message in the thread, the host queues it', () => {
    open(AiState.Busy);

    enter(type('also make it blue'));

    expect([...document.querySelectorAll('.user p')].map((p) => p.textContent)).toEqual(['first']);
  });

  it('keeps Stop next to Send once there is text', () => {
    open(AiState.Busy);
    expect(document.querySelector('[data-testid="ai-send"]')).toBeNull();
    expect(document.querySelector('[data-testid="ai-cancel"]')).not.toBeNull();

    type('more');

    expect(document.querySelector('[data-testid="ai-send"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="ai-cancel"]')).not.toBeNull();
  });

  it('puts the message in the thread straight away when the agent is idle', () => {
    open(AiState.Ready);

    enter(type('hello'));

    expect([...document.querySelectorAll('.user p')].map((p) => p.textContent)).toEqual(['first', 'hello']);
  });
});

describe('queued messages in the thread', () => {
  it('shows each as a queued bubble after the thread', () => {
    open(AiState.Busy, [{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }]);

    const bubbles = [...document.querySelectorAll('[data-testid="ai-queued"]')];

    expect(bubbles.map((b) => b.querySelector('p')!.textContent)).toEqual(['one', 'two']);
    expect(bubbles[0]!.textContent).toContain('Queued');
  });

  it('removes one on request', () => {
    const tohost = open(AiState.Busy, [{ id: 'a', text: 'one' }]);

    document.querySelector<HTMLButtonElement>('[data-testid="ai-queued-remove"]')!.click();

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiQueueRemove, id: 'a' });
  });

  it('edits one in place and saves it on Enter', () => {
    const tohost = open(AiState.Busy, [{ id: 'a', text: 'one' }]);

    document.querySelector<HTMLButtonElement>('[data-testid="ai-queued-edit"]')!.click();
    flushSync();
    const box = document.querySelector<HTMLTextAreaElement>('[data-testid="ai-queued-input"]')!;
    box.value = 'one, better';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    enter(box);

    expect(tohost).toHaveBeenCalledWith({ kind: ToHost.AiQueueEdit, id: 'a', text: 'one, better' });
    expect(document.querySelector('[data-testid="ai-queued-input"]')).toBeNull();
  });
});
