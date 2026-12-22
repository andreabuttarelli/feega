import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToHost } from '../messages';
import QuickAsk from './QuickAsk.svelte';

const RECT = { x: 100, y: 200, width: 80, height: 40 };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

async function typed(onchat: (text: string, context: string | null) => boolean) {
  const tohost = vi.fn();
  mounted = mount(QuickAsk as never, { target: document.body, props: { rect: RECT, scale: 1, hidden: false, selection: 'a', focusTick: 1, context: 'the selected card', tohost, oncopy: vi.fn(), onnote: vi.fn(), onchat } });
  flushSync();
  await tick();
  const field = document.querySelector('textarea') as HTMLTextAreaElement;
  field.value = 'make it red';
  field.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  flushSync();

  return tohost;
}

describe('the ask next to a selected element with a chat open', () => {
  it('writes in the open chat, with the element, and starts no new thread', async () => {
    const onchat = vi.fn().mockReturnValue(true);
    const tohost = await typed(onchat);

    expect(onchat).toHaveBeenCalledWith('make it red', 'the selected card');
    expect(tohost).not.toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.AiStart }));
  });
});
