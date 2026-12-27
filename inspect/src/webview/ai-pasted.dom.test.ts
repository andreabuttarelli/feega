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
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;
const tohost = vi.fn();
const long = Array.from({ length: 12 }, (_, at) => `line ${at} <img src=x onerror=alert(1)>`).join('\n');

const open = () => {
  ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true } as never];
  ai.agent = 'claude';
  ai.state = AiState.Ready;
  ai.items = [];
  ai.pasted = [];
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
  flushSync();
};

const field = () => document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement;

const paste = (text: string) => {
  const event = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown };
  event.clipboardData = { files: [], getData: () => text };
  field().dispatchEvent(event);
  flushSync();

  return event;
};

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  tohost.mockReset();
  ai.items = [];
  ai.pasted = [];
  ai.agent = null;
  ai.agents = [];
});

describe('a long paste in the message field', () => {
  it('becomes an attachment chip and leaves the field empty', () => {
    open();
    const event = paste(long);

    expect(event.defaultPrevented).toBe(true);
    expect(field().value).toBe('');
    expect(document.querySelector('[data-testid=ai-pasted-chip]')?.textContent).toContain('12 lines');
  });

  it('keeps a short paste in the field', () => {
    open();

    expect(paste('hello').defaultPrevented).toBe(false);
  });

  it('is sent in full between markers, with no html let through the chip', () => {
    open();
    paste(long);
    field().value = 'look at this';
    field().dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    (document.querySelector('[data-testid=ai-send]') as HTMLButtonElement).click();
    flushSync();

    const sent = tohost.mock.calls.map(([message]) => message).find((message) => message.kind === ToHost.AiSend);

    expect(sent.text.startsWith('look at this')).toBe(true);
    expect(sent.text).toContain(`<<<pasted-text lines=12 kind=text>>>\n${long}\n<<<end-pasted-text>>>`);
    expect(document.querySelector('[data-testid=ai-pasted-chip]')).toBeNull();
    expect(document.querySelector('[data-testid=ai-sent-pasted]')?.textContent).toContain('12 lines');
    expect(document.querySelector('.user img')).toBeNull();
  });

  it('is kept in the chat state while the panel is closed', () => {
    open();
    paste(long);
    unmount(mounted!);
    mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost, capture: async () => null } });
    flushSync();

    expect(document.querySelectorAll('[data-testid=ai-pasted-chip]')).toHaveLength(1);
  });

  it('opens to be read and edited, and goes back into the message', () => {
    open();
    paste(long);
    (document.querySelector('[data-testid=ai-pasted-chip]') as HTMLElement).click();
    flushSync();
    const area = document.querySelector('[data-testid=pasted-text]') as HTMLTextAreaElement;

    expect(area.value).toBe(long);

    (document.querySelector('[data-testid=pasted-put]') as HTMLButtonElement).click();
    flushSync();

    expect(field().value).toBe(long);
    expect(document.querySelector('[data-testid=ai-pasted-chip]')).toBeNull();

    (document.querySelector('[data-testid=ai-pasted-undo]') as HTMLButtonElement).click();
    flushSync();

    expect(field().value).toBe('');
    expect(document.querySelectorAll('[data-testid=ai-pasted-chip]')).toHaveLength(1);
  });
});
