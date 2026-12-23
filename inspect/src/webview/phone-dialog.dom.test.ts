import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhoneState } from '../host/phone-port';
import PhoneDialog from './PhoneDialog.svelte';
import { liveProps } from './phone-dialog.live.svelte';
import { BROWSERS_WORDS } from './phone-view';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
});

const LINK = `https://oh.feega.app/pair#abcdefghij.${'A'.repeat(22)}.${'a1'.repeat(12)}`;
const ADA = { id: 'dev-1', name: "Ada's iPhone", lastUsedAt: Date.now() };

function shown(props: Record<string, unknown> = {}) {
  const calls = { onshow: vi.fn(), onremove: vi.fn(), onbrowsersoff: vi.fn(), onsignin: vi.fn(), onclose: vi.fn() };
  const data = { phase: PhoneState.Ready, link: LINK, phones: [ADA], ...calls, ...props };
  mounted = mount(PhoneDialog, { target: document.body, props: data as never });
  flushSync();

  return calls;
}

const at = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('the your phone dialog', () => {
  it('shows the code and each phone, and removes one phone by its id', () => {
    const calls = shown();

    expect(at('share-qr')).not.toBeNull();
    expect(at('phone-row')?.textContent).toContain("Ada's iPhone");
    expect(at('phone-row')?.textContent).toContain('connected now');

    at('phone-remove')!.click();

    expect(calls.onremove).toHaveBeenCalledWith('dev-1');
  });

  it('says that signing out phone browsers signs every browser out at once', () => {
    const calls = shown();

    expect(at('phone-browsers-note')?.textContent).toBe(BROWSERS_WORDS);

    at('phone-browsers-off')!.click();

    expect(calls.onbrowsersoff).toHaveBeenCalledOnce();
  });

  it('asks to sign in when the account is not known', () => {
    const calls = shown({ phase: PhoneState.SignIn, link: undefined, phones: [] });

    at('phone-signin')!.click();

    expect(calls.onsignin).toHaveBeenCalledOnce();
    expect(at('share-qr')).toBeNull();
  });

  it('asks for a new code by itself when the code runs out, once', async () => {
    vi.useFakeTimers();
    const calls = shown();

    await vi.advanceTimersByTimeAsync(121_000);
    flushSync();

    expect(calls.onshow).toHaveBeenCalledOnce();
  });

  it('turns into iPhone connected when a new phone appears, and done closes it', async () => {
    const onclose = vi.fn();
    const props = liveProps({ phase: PhoneState.Ready, link: LINK, phones: [], onshow: vi.fn(), onremove: vi.fn(), onbrowsersoff: vi.fn(), onsignin: vi.fn(), onclose });
    mounted = mount(PhoneDialog, { target: document.body, props });
    flushSync();

    props.phones = [ADA];
    flushSync();

    expect(at('phone-connected')?.textContent).toBe('iPhone connected');

    at('phone-done')!.click();

    expect(onclose).toHaveBeenCalledOnce();
  });
});
