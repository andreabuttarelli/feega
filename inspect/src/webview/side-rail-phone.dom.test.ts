import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./desk-state.svelte', () => ({ bridge: { shell: 'tauri' }, desk: { state: null } }));
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { PhoneState } from '../host/phone-port';
import { SWITCH_WORDS } from './share-panel';

const LINK = 'https://oh.feega.app/pair#host.print.token';
const connected = { state: PhoneState.Ready, link: LINK, phones: [{ id: 'p1', name: 'iPhone', lastUsedAt: null }] };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const rail = (onpair = vi.fn()) => {
  const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));
  mounted = mount(SideRail, { target: document.body, props: { projects: [], account: 'ada@x.test', team: null, onact: vi.fn(), waiting: false, onsignin: vi.fn(), oncancel: vi.fn(), onsignout: vi.fn(), oninvite: null, onconnect: null, pairing: connected, onpair, logo } });
  flushSync();

  return document.querySelector<HTMLButtonElement>('[data-testid=rail-phone]');
};

describe('the phone icon on the rail', () => {
  it('stays with a device already connected and asks for a new code', () => {
    const onpair = vi.fn();

    rail(onpair)!.click();
    flushSync();

    expect(onpair).toHaveBeenCalled();
    expect(document.querySelector('[data-testid=phone-qr] path')).not.toBeNull();
  });

  it('says who can connect', () => {
    rail()!.click();
    flushSync();

    expect(document.querySelector('[data-testid=phone-panel]')?.textContent).toContain(SWITCH_WORDS.phone);
    expect(SWITCH_WORDS.phone).toBe('only devices signed in with your account can connect');
  });
});
