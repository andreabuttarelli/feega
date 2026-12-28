import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ConnectorsDialog from './ConnectorsDialog.svelte';

const LONG_MS = 30_000;

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('ConnectorsDialog with no answer', () => {
  it('stops checking and offers retry and sign in', () => {
    vi.useFakeTimers();
    const onlist = vi.fn();
    const onsignin = vi.fn();
    mounted = mount(ConnectorsDialog, { target: document.body, props: { view: null, onlist, onsignin, onconnect: vi.fn(), ondisconnect: vi.fn(), onclose: vi.fn() } });
    flushSync();

    vi.advanceTimersByTime(LONG_MS);
    flushSync();

    expect(document.body.textContent).not.toContain('Checking your Feega account');
    document.querySelector<HTMLButtonElement>('[data-testid="connectors-retry"]')!.click();
    expect(onlist).toHaveBeenCalledTimes(2);
    document.querySelector<HTMLButtonElement>('[data-testid="connectors-signin"]')!.click();
    expect(onsignin).toHaveBeenCalledOnce();
  });
});
