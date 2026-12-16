import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatFooter from './ChatFooter.svelte';
import { Worktree } from './chat-worktree';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const footer = (props: Partial<Parameters<typeof ChatFooter>[1]> = {}) => {
  const onenter = vi.fn();
  const onstop = vi.fn();
  mounted = mount(ChatFooter, { target: document.body, props: { place: 'main checkout', branch: 'master', enterable: false, model: 'Sonnet', usage: null, worktree: Worktree.None, onenter, onstop, ...props } });
  flushSync();

  return { onenter, onstop };
};

describe('the chat footer', () => {
  it('names the checkout, the branch and the model', () => {
    footer();

    expect(q('chat-footer-place')?.textContent).toContain('main checkout');
    expect(q('chat-footer-place')?.textContent).toContain('master');
    expect(q('chat-footer-model')?.textContent).toBe('Sonnet');
  });

  it('omits the branch it does not know', () => {
    footer({ branch: null });

    expect(q('chat-footer-place')?.textContent?.trim()).toBe('main checkout');
  });

  it('shows an empty meter while the agent reports no usage', () => {
    footer();

    expect(q('chat-footer-usage')?.getAttribute('data-percent')).toBe('0');
    expect(q('chat-footer-usage')?.getAttribute('data-tone')).toBe('ok');
  });

  it.each([
    [50000, 'ok'],
    [140000, 'warn'],
    [180000, 'danger']
  ])('colours %i of 200000 tokens as %s', (used, tone) => {
    footer({ usage: { used, size: 200000 } });

    expect(q('chat-footer-usage')?.getAttribute('data-tone')).toBe(tone);
  });

  it('shows the ring with the percent used and the tokens in the tooltip', () => {
    footer({ usage: { used: 53000, size: 200000 } });

    expect(q('chat-footer-usage')?.getAttribute('title')).toBe('53,000 of 200,000 tokens used (27%)');
    expect(q('chat-footer-usage')?.getAttribute('data-percent')).toBe('27');
  });

  it('opens a Context panel from the ring with only the total, the bar and the free space', async () => {
    footer({ usage: { used: 182200, size: 400000 } });

    q('chat-footer-usage')!.click();
    await new Promise((r) => setTimeout(r, 50));
    flushSync();

    expect(q('context-title')?.textContent).toBe('Context');
    expect(q('context-total')?.textContent).toContain('46% used');
    expect(q('context-total')?.textContent).toContain('182.2K / 400K');
    expect([...document.querySelectorAll('[data-testid="context-row"] .name')].map((r) => r.textContent)).toEqual(['Used', 'Free space']);
  });

  it('lists the categories the provider reports', async () => {
    footer({ usage: { used: 100, size: 400, categories: [{ name: 'Messages', tokens: 60 }, { name: 'System prompt', tokens: 40 }] } });

    q('chat-footer-usage')!.click();
    await new Promise((r) => setTimeout(r, 50));
    flushSync();

    expect([...document.querySelectorAll('[data-testid="context-row"] .name')].map((r) => r.textContent)).toEqual(['Messages', 'System prompt', 'Free space']);
  });

  it('enters the worktree from its label, only when it can', () => {
    const { onenter } = footer({ place: 'worktree 1e91', branch: 'feega/agent-1e91', enterable: true });

    q('chat-footer-place')!.click();

    expect(onenter).toHaveBeenCalledOnce();
    unmount(mounted!);
    mounted = null;
    footer();
    expect(q('chat-footer-place')?.tagName).not.toBe('BUTTON');
  });

  it('shows no dot nor actions outside a worktree', () => {
    footer();

    expect(q('chat-footer-dot')).toBeNull();
    expect(q('chat-footer-follow')).toBeNull();
  });

  it('pulses a green dot and offers Follow and Stop while the agent works', () => {
    const { onenter, onstop } = footer({ enterable: true, worktree: Worktree.Working });

    expect(q('chat-footer-dot')?.getAttribute('data-state')).toBe('working');
    expect(q('chat-footer-follow')?.getAttribute('title')).toBe('Follow');
    expect(q('chat-footer-stop')?.getAttribute('title')).toBe('Stop and discard');
    q('chat-footer-follow')!.click();
    expect(onenter).toHaveBeenCalledOnce();
    expect(onstop).not.toHaveBeenCalled();
  });

  it('asks before discarding and only then stops', () => {
    const { onstop } = footer({ enterable: true, worktree: Worktree.Working });

    q('chat-footer-stop')!.click();
    flushSync();
    expect(onstop).not.toHaveBeenCalled();
    expect(q('chat-footer-confirm')?.textContent).toContain('Discard?');

    q('chat-footer-no')!.click();
    flushSync();
    expect(q('chat-footer-confirm')).toBeNull();
    expect(onstop).not.toHaveBeenCalled();

    q('chat-footer-stop')!.click();
    flushSync();
    q('chat-footer-yes')!.click();
    expect(onstop).toHaveBeenCalledOnce();
  });

  it('keeps a still green dot and no actions when idle in the worktree', () => {
    footer({ enterable: true, worktree: Worktree.Idle });

    expect(q('chat-footer-dot')?.getAttribute('data-state')).toBe('idle');
    expect(q('chat-footer-follow')).toBeNull();
    expect(q('chat-footer-stop')).toBeNull();
  });
});
