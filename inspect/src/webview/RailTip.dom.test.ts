import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentRail from './AgentRail.svelte';
import { TIP_AUTO_HIDE_MS } from './rail-tip';
import type { AgentDef } from '../agents/agent-def';

let mounted: ReturnType<typeof mount> | null = null;

const def = { slug: 'claude', name: 'Claude', provider: 'claude' } as AgentDef;
const LONG = 'Rewrite the pricing section so the three plans line up, then check the mobile layout and the dark mode contrast again';
const chats = [{ id: '1', agent: 'claude', slug: 'claude', running: false, title: LONG, updatedAt: 1 }] as never;

const rail = () => {
  mounted = mount(AgentRail, { target: document.body, props: { defs: [def], chats, unread: {}, needsReply: null, current: null, onpick: () => undefined, onedit: () => undefined, onchat: () => undefined, onpin: () => undefined, onnew: () => undefined, onall: () => undefined } });
  flushSync();
};

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

const show = async () => {
  (q('rail-agent')!.closest('.tip-anchor') as HTMLElement).dispatchEvent(new FocusEvent('focus'));
  flushSync();
  await vi.advanceTimersByTimeAsync(400);
};

const hover = (el: HTMLElement, type: 'pointerenter' | 'pointerleave') => {
  el.dispatchEvent(new MouseEvent(type, { bubbles: false }));
  flushSync();
};

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('the agent message preview tip', () => {
  it('shows the message on a single faded line', async () => {
    rail();
    await show();

    const detail = q('rail-tip-detail')!;
    expect(detail.textContent).toBe(LONG);
    expect(detail.classList.contains('one-line')).toBe(true);
  });

  it('leaves the agent name out of the preview', async () => {
    rail();
    await show();

    expect(q('rail-tip')!.textContent).not.toContain('Claude');
  });

  it('shows no close button until hovered', async () => {
    rail();
    await show();

    expect(q('rail-tip-close')).toBeNull();
    hover(q('rail-tip')!, 'pointerenter');
    expect(q('rail-tip-close')).not.toBeNull();
  });

  it('dismisses the preview with the close button', async () => {
    rail();
    await show();
    hover(q('rail-tip')!, 'pointerenter');

    q('rail-tip-close')!.click();
    flushSync();
    await vi.advanceTimersByTimeAsync(50);

    expect(q('rail-tip')).toBeNull();
  });

  it('hides itself after the delay', async () => {
    rail();
    await show();

    await vi.advanceTimersByTimeAsync(TIP_AUTO_HIDE_MS + 50);

    expect(q('rail-tip')).toBeNull();
  });

  it('stays while hovered and hides after leaving', async () => {
    rail();
    await show();
    hover(q('rail-tip')!, 'pointerenter');

    await vi.advanceTimersByTimeAsync(TIP_AUTO_HIDE_MS * 3);
    expect(q('rail-tip')).not.toBeNull();

    hover(q('rail-tip')!, 'pointerleave');
    await vi.advanceTimersByTimeAsync(TIP_AUTO_HIDE_MS + 50);
    expect(q('rail-tip')).toBeNull();
  });
});
