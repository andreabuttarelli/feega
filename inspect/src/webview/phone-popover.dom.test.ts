import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhoneState } from '../host/phone-port';
import PhonePopover from './PhonePopover.svelte';
import { BROWSERS_WORDS } from './phone-view';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const LINK = `https://oh.feega.app/pair#h=abcdefghij&k=${'A'.repeat(43)}&t=${'t'.repeat(32)}`;

async function shown(props: Partial<Parameters<typeof mount<any, any>>[1]['props']> = {}) {
  const calls = { onshow: vi.fn(), onremove: vi.fn(), onbrowsersoff: vi.fn(), onsignin: vi.fn() };
  const view = mount(PhonePopover, { target: document.body, props: { phase: PhoneState.Ready, link: LINK, phones: [{ id: 'dev-1', name: 'Ada iPhone', lastUsedAt: null }], anchor: null, ...calls, ...props } });
  mounted = view;
  (view as unknown as { reveal: () => void }).reveal();
  flushSync();
  await vi.waitFor(() => expect(document.querySelector('[data-testid="phone-popover"]')).not.toBeNull());

  return calls;
}

const at = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('the Your phone dialog', () => {
  it('shows the code and each phone, and removes one phone by its id', async () => {
    const calls = await shown();

    expect(at('share-qr')).not.toBeNull();
    expect(at('phone-row')?.textContent).toContain('Ada iPhone');

    at('phone-remove')!.click();

    expect(calls.onremove).toHaveBeenCalledWith('dev-1');
  });

  it('says in one sentence that signing out phone browsers cuts every phone', async () => {
    const calls = await shown();

    expect(at('phone-browsers-note')?.textContent).toBe(BROWSERS_WORDS);

    at('phone-browsers-off')!.click();

    expect(calls.onbrowsersoff).toHaveBeenCalledOnce();
  });

  it('asks to sign in when the account is not known', async () => {
    const calls = await shown({ phase: PhoneState.SignIn, link: undefined, phones: [] });

    at('phone-signin')!.click();

    expect(calls.onsignin).toHaveBeenCalledOnce();
    expect(at('share-qr')).toBeNull();
  });
});
