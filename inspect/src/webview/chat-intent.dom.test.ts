import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToHost, type HostMessage } from '../messages';
import { WAKE_THROTTLE_MS, watchChatIntent } from './chat-intent';

let sent: HostMessage[] = [];
let clock = 0;
let stop: () => void = () => undefined;

beforeEach(() => {
  sent = [];
  clock = 0;
  document.body.innerHTML = '<textarea data-testid="ai-input"></textarea><button data-testid="other"></button>';
  stop = watchChatIntent(document, (message) => sent.push(message), () => clock);
});

afterEach(() => stop());

const input = () => document.querySelector<HTMLElement>('[data-testid="ai-input"]')!;

describe('the chat intent', () => {
  it('stays quiet when the box is focused by the editor opening', () => {
    input().focus();

    expect(sent).toHaveLength(0);
  });

  it('wakes the agent when the person presses in the box', () => {
    input().dispatchEvent(new Event('pointerdown', { bubbles: true }));

    expect(sent).toEqual([{ kind: ToHost.AiWake }]);
  });

  it('wakes the agent when the person types', () => {
    input().dispatchEvent(new Event('input', { bubbles: true }));

    expect(sent).toEqual([{ kind: ToHost.AiWake }]);
  });

  it('ignores presses elsewhere', () => {
    document.querySelector('[data-testid="other"]')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));

    expect(sent).toHaveLength(0);
  });

  it('does not repeat the wake on every key', () => {
    input().dispatchEvent(new Event('input', { bubbles: true }));
    input().dispatchEvent(new Event('input', { bubbles: true }));
    clock = WAKE_THROTTLE_MS;
    input().dispatchEvent(new Event('input', { bubbles: true }));

    expect(sent).toHaveLength(2);
  });
});
