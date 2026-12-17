import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AiPanel from './AiPanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (focusTick: number) => {
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null, focusTick } });
  flushSync();
};

const input = () => document.querySelector('[data-testid="ai-input"]') as HTMLTextAreaElement;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('the chat input', () => {
  it('takes focus when asked to', async () => {
    show(1);
    await settle();

    expect(document.activeElement).toBe(input());
  });

  it('keeps out of the way when nobody asked', async () => {
    show(0);
    await settle();

    expect(document.activeElement).not.toBe(input());
  });
});
