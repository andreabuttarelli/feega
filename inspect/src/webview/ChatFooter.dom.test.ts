import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatFooter from './ChatFooter.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const footer = (props: Partial<Parameters<typeof ChatFooter>[1]> = {}) => {
  const onenter = vi.fn();
  mounted = mount(ChatFooter, { target: document.body, props: { place: 'main checkout', branch: 'master', enterable: false, model: 'Sonnet', usage: null, onenter, ...props } });
  flushSync();

  return { onenter };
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

  it('hides the ring while the agent reports no usage', () => {
    footer();

    expect(q('chat-footer-usage')).toBeNull();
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
});
