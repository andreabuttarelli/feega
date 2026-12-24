import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encode } from 'uqr';
import { OrgRoleName } from '../../../src/lib/org-roles';
import { PhoneState } from '../host/phone-port';
import { AccountState, ShareState, ToView } from '../messages';
import SharePanel, { type SharePanelProps } from './SharePanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const LINK = 'https://share.example.test/s/stub';
const CODE = 'https://oh.example.test/pair#stub.code.token';

const liveShare = { kind: ToView.Share, state: ShareState.Live, available: true, name: 'site', visibility: 'link', orgSharing: false, linkSharing: true, teamUrl: '', upgradeUrl: '', url: LINK, visitors: [{ userId: 'u1', name: 'Ada', role: 'viewer' }], notice: false } as const;
const idleShare = { ...liveShare, state: ShareState.Idle, url: undefined, visitors: [] } as const;

function panel(props: Partial<SharePanelProps> = {}) {
  const calls = { start: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), invite: vi.fn(), role: vi.fn(), kick: vi.fn(), pair: vi.fn(), pairRemove: vi.fn() };
  const all: SharePanelProps = {
    share: idleShare,
    account: AccountState.SignedIn,
    pairing: null,
    canInvite: true,
    roles: [OrgRoleName.Viewer, OrgRoleName.ContentEditor],
    invited: null,
    onshow: vi.fn(),
    onpair: calls.pair,
    onpairremove: calls.pairRemove,
    onstart: calls.start,
    onstop: calls.stop,
    onkick: calls.kick,
    onrole: calls.role,
    oninvite: calls.invite,
    onsignin: vi.fn(),
    ...props
  };
  mounted = mount(SharePanel, { target: document.body, props: all });
  flushSync();
  (document.querySelector('[data-testid="share-button"]') as HTMLButtonElement).click();
  flushSync();

  return calls;
}

const byId = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('share panel', () => {
  it('shows nothing reachable and no link while open to others is off', () => {
    panel();

    expect(byId('share-switch')?.getAttribute('aria-checked')).toBe('false');
    expect(byId('share-qr')).toBeNull();
    expect(byId('share-qr-off')).not.toBeNull();
    expect(byId('share-meaning')?.textContent).toContain('nothing is reachable from outside');
    expect(byId('share-stop')).toBeNull();
  });

  it('turns on from the switch', () => {
    const calls = panel();
    byId('share-switch')!.click();

    expect(calls.start).toHaveBeenCalledOnce();
  });

  it('asks once before opening when the notice is due', () => {
    const calls = panel({ share: { ...idleShare, notice: true } });
    byId('share-switch')!.click();
    flushSync();

    expect(calls.start).not.toHaveBeenCalled();
    byId('share-confirm')!.click();

    expect(calls.start).toHaveBeenCalledOnce();
  });

  it('shows a scannable local code of the link when on, with copy and stop', () => {
    const calls = panel({ share: liveShare });
    const path = byId('share-qr')!.querySelector('path')!.getAttribute('d')!;
    const { data } = encode(LINK, { border: 0, ecc: 'M' });
    const dark = data.flat().filter(Boolean).length;

    expect(path.split('M').length - 1).toBe(dark);
    expect(byId('share-copy')?.textContent).toContain('copy the link');
    byId('share-stop')!.click();

    expect(calls.stop).toHaveBeenCalledOnce();
  });

  it('lists who is in with their right and lets the owner change it or remove them', () => {
    const calls = panel({ share: liveShare });

    expect(byId('share-person')?.textContent).toContain('Ada');
    byId('share-role')!.click();
    expect(calls.role).toHaveBeenCalledWith('u1', 'editor');
    byId('share-kick')!.click();
    expect(calls.kick).toHaveBeenCalledWith('u1');
    expect(byId('share-connected')?.textContent).toContain('1 connected now');
  });

  it('invites several emails with the chosen right', () => {
    const calls = panel();
    const field = byId('share-emails') as HTMLInputElement;
    field.value = 'a@b.co, c@d.co e@f.co';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    byId('share-right-look')!.click();
    flushSync();
    byId('share-invite')!.click();

    expect(calls.invite).toHaveBeenCalledWith('a@b.co c@d.co e@f.co', OrgRoleName.Viewer);
  });

  it('refuses a malformed email', () => {
    panel();
    const field = byId('share-emails') as HTMLInputElement;
    field.value = 'nobody';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect((byId('share-invite') as HTMLButtonElement).disabled).toBe(true);
    expect(byId('share-invalid')?.textContent).toContain('nobody');
  });

  it('offers only the rights that exist', () => {
    panel({ roles: [OrgRoleName.Viewer] });

    expect(byId('share-right-edit')).toBeNull();
    expect(byId('share-rights')?.textContent).toContain('can look');
  });

  it('asks to sign in in one line and still shows the code area', () => {
    panel({ account: AccountState.SignedOut });

    expect(byId('share-signin-line')).not.toBeNull();
    expect(byId('share-signin')).not.toBeNull();
    expect(byId('share-qr-off')).not.toBeNull();
    expect(byId('share-emails')).toBeNull();
  });

  it('hides my phone when pairing is off', () => {
    panel();

    expect(byId('share-who')).toBeNull();
  });

  it('shows the pairing code under my phone and renews it', () => {
    const calls = panel({ pairing: { state: PhoneState.Ready, link: CODE, phones: [] } });
    byId('share-who-phone')!.click();
    flushSync();
    const { data } = encode(CODE, { border: 0, ecc: 'M' });

    expect(byId('share-qr')!.querySelector('path')!.getAttribute('d')!.split('M').length - 1).toBe(data.flat().filter(Boolean).length);
    expect(byId('share-code-left')?.textContent).toContain('2:00');
    expect(byId('share-phone-note')?.textContent).toContain('nobody else can reach');
    expect(calls.pair).toHaveBeenCalled();
  });

  it('lists a paired phone and removes it', () => {
    const calls = panel({ pairing: { state: PhoneState.Ready, link: CODE, phones: [{ id: 'p1', name: 'iPhone', lastUsedAt: null }] } });
    byId('share-phone-remove')!.click();

    expect(calls.pairRemove).toHaveBeenCalledWith('p1');
  });

  it('does not render the hand off to clients', () => {
    panel({ share: liveShare });

    expect(document.body.textContent).not.toContain('hand off');
  });
});
