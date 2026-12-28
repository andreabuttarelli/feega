import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import AiPanel from './AiPanel.svelte';
import { ai } from './ai-state.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the @ menu in the message box', () => {
  it('lists only providers that helpers may use, and fills the pick in', () => {
    ai.agents = [
      { id: 'claude', label: 'Claude Code', installed: true, install: '', adapter: false, helpers: true },
      { id: 'opencode', label: 'OpenCode', installed: true, install: '', adapter: false, helpers: false }
    ] as never;
    ai.agent = 'claude';
    mounted = mount(AiPanel, { target: document.body, props: { column: true, context: null, tohost: () => undefined, capture: async () => null } });
    const box = document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement;

    box.value = '@';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(document.querySelector('[data-testid=ai-mention-claude]')).not.toBeNull();
    expect(document.querySelector('[data-testid=ai-mention-opencode]')).toBeNull();

    (document.querySelector('[data-testid=ai-mention-claude]') as HTMLButtonElement).click();
    flushSync();

    expect(box.value).toBe('@claude ');
  });
});
