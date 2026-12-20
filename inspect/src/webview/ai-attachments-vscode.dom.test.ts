vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
  (globalThis as { acquireVsCodeApi?: unknown }).acquireVsCodeApi = () => ({ postMessage: () => undefined });
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AiPanel from './AiPanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

describe('the drop overlay inside VS Code', () => {
  it('tells the user to hold Shift, because VS Code needs it to drop into a webview', () => {
    mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null } });
    flushSync();
    const event = new Event('dragenter', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files: [], getData: () => '' } });

    document.querySelector('.composer')!.dispatchEvent(event);
    flushSync();

    expect(document.querySelector('[data-testid="ai-drop-hint"]')?.textContent).toBe('Hold Shift to drop into Feega');
  });
});
