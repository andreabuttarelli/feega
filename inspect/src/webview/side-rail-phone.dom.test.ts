import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: { shell: 'tauri' } as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { PhoneState } from '../host/phone-port';
import { IPHONE_APP_LINK } from '../../../packages/share-protocol/src/phone-link';
import type { Pairing } from './rail-phone';
import { SWITCH_WORDS } from './share-panel';
import { qrOf } from './share-qr';

const LINK = 'https://oh.feega.app/pair#host.print.token';
const connected = { state: PhoneState.Ready, link: LINK, phones: [{ id: 'p1', name: 'iPhone', lastUsedAt: null }] };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  mockDesk.bridge = { shell: 'tauri' };
  document.body.innerHTML = '';
});

const rail = (onpair = vi.fn(), pairing: Pairing | null = connected) => {
  const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));
  mounted = mount(SideRail, { target: document.body, props: { projects: [], account: 'ada@x.test', team: null, onact: vi.fn(), waiting: false, onsignin: vi.fn(), oncancel: vi.fn(), onsignout: vi.fn(), oninvite: null, onconnect: null, pairing, onpair, logo } });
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

  it('shows with no desktop bridge', () => {
    mockDesk.bridge = undefined;

    expect(rail()).not.toBeNull();
  });

  it('shows only the download link for a visitor with no pairing', () => {
    const onpair = vi.fn();
    mockDesk.bridge = undefined;

    rail(onpair, null)!.click();
    flushSync();

    expect(onpair).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid=phone-qr] path')?.getAttribute('d')).toBe(qrOf(IPHONE_APP_LINK).path);
    expect(document.querySelector('[data-testid=phone-qr] path')?.getAttribute('d')).not.toBe(qrOf(LINK).path);
  });
});
