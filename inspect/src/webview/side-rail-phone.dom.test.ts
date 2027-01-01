import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: { shell: 'tauri' } as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import PhonePanel from './PhonePanel.svelte';
import { PhoneState } from '../host/phone-port';
import { AccountState, ToHost } from '../messages';
import { IPHONE_APP_LINK, phonePageOf } from '../../../packages/share-protocol/src/phone-link';
import { toHost } from './host';
import { livePanel } from './phone-panel.live.svelte';
import type { Pairing } from './rail-phone';
import { SWITCH_WORDS } from './share-panel';
import { qrOf } from './share-qr';

const LINK = 'https://oh.feega.app/pair#host.print.token';
const PAGE = phonePageOf('https://oh.feega.app');
const connected: Pairing = { state: PhoneState.Ready, link: LINK, phones: [{ id: 'p1', name: 'iPhone', lastUsedAt: null }] };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  mockDesk.bridge = { shell: 'tauri' };
  vi.mocked(toHost).mockClear();
  document.body.innerHTML = '';
});

const rail = ({ onpair = vi.fn(), onsignin = vi.fn(), pairing = connected, account = 'ada@x.test' as string | null, waiting = false }: { onpair?: () => void; onsignin?: () => void; pairing?: Pairing | null; account?: string | null; waiting?: boolean } = {}) => {
  const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));
  mounted = mount(SideRail, { target: document.body, props: { projects: [], account, team: null, onact: vi.fn(), waiting, onsignin, oncancel: vi.fn(), onsignout: vi.fn(), oninvite: null, onconnect: null, pairing, onpair, logo } });
  flushSync();

  return document.querySelector<HTMLButtonElement>('[data-testid=rail-phone]')!;
};

const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

const qrPath = () => document.querySelector('[data-testid=phone-qr] path')?.getAttribute('d');

describe('the phone icon on the rail', () => {
  it('shows the pairing code when ready and asks for a new code', () => {
    const onpair = vi.fn();
    click(rail({ onpair }));

    expect(onpair).toHaveBeenCalled();
    expect(qrPath()).toBe(qrOf(LINK).path);
    expect(qrPath()).not.toBe(qrOf(IPHONE_APP_LINK).path);
  });

  it('never draws the install address as the code', () => {
    const install = qrOf(IPHONE_APP_LINK).path;
    const cases: Array<{ pairing: Pairing | null; account: string | null }> = [
      { pairing: null, account: 'ada@x.test' },
      { pairing: { state: PhoneState.SignIn, phones: [] }, account: null },
      { pairing: { state: PhoneState.Off, phones: [] }, account: 'ada@x.test' },
      { pairing: { state: PhoneState.Unavailable, phones: [] }, account: 'ada@x.test' },
      { pairing: connected, account: 'ada@x.test' }
    ];
    for (const one of cases) {
      mounted && unmount(mounted);
      mounted = null;
      document.body.innerHTML = '';
      click(rail(one));
      expect(qrPath()).not.toBe(install);
    }
  });

  it('opens the pairing link, not the app link', () => {
    click(rail());
    click(document.querySelector('[data-testid=phone-open]')!);

    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.External, url: LINK });
  });

  it('says who can connect', () => {
    click(rail());

    expect(document.querySelector('[data-testid=phone-panel]')?.textContent).toContain(SWITCH_WORDS.phone);
    expect(SWITCH_WORDS.phone).toBe('only devices signed in with your account can connect');
  });

  it('shows with no desktop bridge', () => {
    mockDesk.bridge = undefined;

    expect(rail()).not.toBeNull();
  });

  it('shows the page code with no pairing and no empty panel', () => {
    const onpair = vi.fn();
    mockDesk.bridge = undefined;
    click(rail({ onpair, pairing: null }));

    expect(onpair).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid=phone-panel]')?.textContent).not.toContain('Open a project');
    expect(qrPath()).toBe(qrOf(PAGE).path);
    expect(document.querySelector('[data-testid=phone-no-project]')).toBeNull();
    expect(document.querySelector('[data-testid=phone-get]')).toBeNull();
  });

  it('asks to sign in when signed out and keeps the page code', () => {
    const onsignin = vi.fn();
    click(rail({ pairing: { state: PhoneState.SignIn, phones: [] }, account: null, onsignin }));
    const button = document.querySelector<HTMLButtonElement>('[data-testid=phone-signin]')!;

    expect(button.textContent).toContain('sign in');
    expect(qrPath()).toBe(qrOf(PAGE).path);
    expect(document.querySelector('[data-testid=phone-signin-line]')?.textContent).toBe('Sign in to connect this computer');
    expect(document.querySelector('[data-testid=phone-copy]')).toBeNull();
    expect(document.querySelector('[data-testid=phone-open]')).toBeNull();
    expect(document.querySelector('[data-testid=phone-get]')).toBeNull();
    click(button);
    expect(onsignin).toHaveBeenCalledOnce();
  });

  it('offers to turn on when phone access is off or failed and keeps the page code', () => {
    for (const state of [PhoneState.Off, PhoneState.Unavailable]) {
      const onpair = vi.fn();
      click(rail({ onpair, pairing: { state, phones: [] } }));
      onpair.mockClear();
      const button = document.querySelector<HTMLButtonElement>('[data-testid=phone-on]')!;

      expect(button.textContent).toBe('turn on');
      expect(qrPath()).toBe(qrOf(PAGE).path);
      expect(document.querySelector('[data-testid=phone-copy]')).toBeNull();
      expect(document.querySelector('[data-testid=phone-open]')).toBeNull();
      click(button);
      expect(onpair).toHaveBeenCalledOnce();

      mounted && unmount(mounted);
      mounted = null;
      document.body.innerHTML = '';
    }
  });

  it('waits without drawing a code while the code is made', () => {
    click(rail({ pairing: { state: PhoneState.Closed, phones: [] } }));

    expect(document.querySelector('[data-testid=phone-qr]')).toBeNull();
    expect(document.querySelector('[data-testid=phone-qr-off]')?.textContent).toBe(SWITCH_WORDS.waiting);
    expect(document.querySelector('[data-testid=phone-copy]')).toBeNull();
    expect(document.querySelector('[data-testid=phone-open]')).toBeNull();
  });

  it('asks for the code once after the person signs in with the panel open', () => {
    const onpair = vi.fn();
    const props = livePanel({ pairing: { state: PhoneState.SignIn, phones: [] }, account: AccountState.SignedOut, onpair, onsignin: vi.fn(), bare: true, summon: 0 });
    mounted = mount(PhonePanel, { target: document.body, props });
    flushSync();
    props.summon = 1;
    flushSync();
    onpair.mockClear();

    props.account = AccountState.SignedIn;
    flushSync();
    flushSync();

    expect(onpair).toHaveBeenCalledOnce();

    props.pairing = connected;
    flushSync();

    expect(onpair).toHaveBeenCalledOnce();
    expect(qrPath()).toBe(qrOf(LINK).path);
  });
});
