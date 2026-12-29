import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encode } from 'uqr';
import { OrgRoleName } from '../../../src/lib/org-roles';
import { PhoneState } from '../host/phone-port';
import { AccountState, ShareState, ToView } from '../messages';
import SharePanel from './SharePanel.svelte';
import type { SharePanelProps } from './share-panel-props';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const LINK = 'https://share.example.test/s/stub';
const CODE = 'https://oh.example.test/pair#stub.code.token';

const liveShare: NonNullable<SharePanelProps['share']> = { kind: ToView.Share, state: ShareState.Live, available: true, name: 'site', visibility: 'link', orgSharing: false, linkSharing: true, teamUrl: '', upgradeUrl: '', url: LINK, visitors: [{ userId: 'u1', name: 'Ada', role: 'viewer' }], notice: false };
const idleShare: NonNullable<SharePanelProps['share']> = { ...liveShare, state: ShareState.Idle, url: undefined, visitors: [] };

function panel(props: Partial<SharePanelProps> = {}) {
  const calls = { start: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), invite: vi.fn(), role: vi.fn(), kick: vi.fn(), pair: vi.fn(), pairRemove: vi.fn(), choose: vi.fn(), manage: vi.fn() };
  const all: SharePanelProps = {
    share: idleShare,
    account: AccountState.SignedIn,
    pairing: null,
    canInvite: true,
    roles: [OrgRoleName.Viewer, OrgRoleName.ContentEditor],
    invited: null,
    teams: [{ id: 't1', name: 'Studio', slug: 'studio', role: 'owner', active: true }, { id: 't2', name: 'Other', slug: 'other', role: 'viewer', active: false }],
    onchooseteam: calls.choose,
    onmanageteam: calls.manage,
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

const goTo = (row: string) => {
  byId(row)!.click();
  flushSync();
};

const dots = (link: string) => encode(link, { border: 0, ecc: 'M' }).data.flat().filter(Boolean).length;

describe('share panel first page', () => {
  it('closed: title, one line and one orange button, no code', () => {
    panel();

    expect(byId('share-main')?.textContent).toContain('nobody can see this site yet');
    expect(byId('share-switch')?.textContent).toBe('create a link');
    expect(byId('share-qr')).toBeNull();
    expect(byId('share-stop')).toBeNull();
    expect(byId('share-emails')).toBeNull();
    expect(byId('share-visitors')).toBeNull();
  });

  it('creates the link from the button', () => {
    const calls = panel();
    byId('share-switch')!.click();

    expect(calls.start).toHaveBeenCalledOnce();
  });

  it('asks once before creating when the notice is due', () => {
    const calls = panel({ share: { ...idleShare, notice: true } });
    byId('share-switch')!.click();
    flushSync();

    expect(calls.start).not.toHaveBeenCalled();
    expect(byId('share-notice')).not.toBeNull();
    byId('share-switch')!.click();

    expect(calls.start).toHaveBeenCalledOnce();
  });

  it('open: a scannable local code of the link, copy, the one grey line and stop', () => {
    const calls = panel({ share: liveShare });
    const path = byId('share-qr')!.querySelector('path')!.getAttribute('d')!;

    expect(path.split('M').length - 1).toBe(dots(LINK));
    expect(byId('share-copy')?.textContent).toContain('copy the link');
    expect(byId('share-meaning')?.textContent).toBe('anyone with the link can look');
    byId('share-stop')!.click();

    expect(calls.stop).toHaveBeenCalledOnce();
  });

  it('shows the three rows and how many are here', () => {
    panel({ share: liveShare, pairing: { state: PhoneState.Ready, link: CODE, phones: [] } });

    expect(byId('share-row-phone')?.textContent).toContain('open on my phone');
    expect(byId('share-row-people')?.textContent).toContain('1');
    expect(byId('share-row-team')?.textContent).toContain('Studio');
  });

  it('hides the phone row when pairing is off', () => {
    panel();

    expect(byId('share-row-phone')).toBeNull();
  });

  it('asks to sign in and shows nothing else to do', () => {
    panel({ account: AccountState.SignedOut });

    expect(byId('share-signin')).not.toBeNull();
    expect(byId('share-switch')).toBeNull();
  });

  it('does not render the hand off to clients', () => {
    panel({ share: liveShare });

    expect(document.body.textContent).not.toContain('hand off');
  });
});

describe('share panel second pages', () => {
  it('people: lists who is here with a menu to change the right or remove', () => {
    const calls = panel({ share: liveShare });
    goTo('share-row-people');
    const menu = byId('share-role') as HTMLSelectElement;

    expect(byId('share-person')?.textContent).toContain('Ada');
    menu.value = 'can edit';
    menu.dispatchEvent(new Event('change', { bubbles: true }));
    expect(calls.role).toHaveBeenCalledWith('u1', 'editor');
    menu.value = 'remove';
    menu.dispatchEvent(new Event('change', { bubbles: true }));
    expect(calls.kick).toHaveBeenCalledWith('u1');
  });

  it('people: says nobody is here when it is empty', () => {
    panel();
    goTo('share-row-people');

    expect(byId('share-nobody')?.textContent).toBe('nobody is here now');
  });

  it('goes back to the first page', () => {
    panel();
    goTo('share-row-people');
    goTo('share-back');

    expect(byId('share-main')).not.toBeNull();
  });

  it('my phone: shows the pairing code, the countdown and asks for a code', () => {
    const calls = panel({ pairing: { state: PhoneState.Ready, link: CODE, phones: [] } });
    goTo('share-row-phone');

    expect(byId('share-qr')!.querySelector('path')!.getAttribute('d')!.split('M').length - 1).toBe(dots(CODE));
    expect(byId('share-code-left')?.textContent).toContain('2:00');
    expect(calls.pair).toHaveBeenCalled();
  });

  it('my phone: lists devices and removes one after a confirmation', () => {
    const calls = panel({ pairing: { state: PhoneState.Ready, link: CODE, phones: [{ id: 'p1', name: 'iPhone', lastUsedAt: null }] } });
    goTo('share-row-phone');
    byId('share-phone-remove')!.click();
    flushSync();

    expect(calls.pairRemove).not.toHaveBeenCalled();
    byId('share-phone-confirm')!.click();

    expect(calls.pairRemove).toHaveBeenCalledWith('p1');
  });

  it('my phone: says the computer is not reachable and offers the switch', () => {
    const calls = panel({ pairing: { state: PhoneState.Off, phones: [] } });
    goTo('share-row-phone');

    expect(byId('share-unreachable')).not.toBeNull();
    byId('share-phone-on')!.click();
    expect(calls.pair).toHaveBeenCalled();
  });

  it('team: invite opens the field with can look preselected and says what they will see', () => {
    const calls = panel();
    goTo('share-row-team');

    expect(byId('share-team-name')?.textContent).toBe('Studio');
    expect(byId('share-emails')).toBeNull();
    goTo('share-invite-open');
    expect(byId('share-right-look')!.getAttribute('aria-checked')).toBe('true');
    expect(byId('share-invite-note')?.textContent).toBe('they will see every project of the team');
    const field = byId('share-emails') as HTMLInputElement;
    field.value = 'a@b.co, c@d.co e@f.co';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    byId('share-invite')!.click();

    expect(calls.invite).toHaveBeenCalledWith('a@b.co c@d.co e@f.co', OrgRoleName.Viewer);
  });

  it('team: refuses a malformed email', () => {
    panel();
    goTo('share-row-team');
    goTo('share-invite-open');
    const field = byId('share-emails') as HTMLInputElement;
    field.value = 'nobody';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect((byId('share-invite') as HTMLButtonElement).disabled).toBe(true);
    expect(byId('share-invalid')?.textContent).toContain('nobody');
  });

  it('team: switches team and opens the rest on oh.feega.app', () => {
    const calls = panel();
    goTo('share-row-team');
    byId('share-team-switch')!.click();
    expect(calls.choose).toHaveBeenCalledWith('t2');
    byId('share-team-manage')!.click();

    expect(calls.manage).toHaveBeenCalledOnce();
  });

  it('team: offers only the rights that exist', () => {
    panel({ roles: [OrgRoleName.Viewer] });
    goTo('share-row-team');
    goTo('share-invite-open');

    expect(byId('share-right-edit')).toBeNull();
    expect(byId('share-rights')?.textContent).toContain('can look');
  });

  it('team: hides the invite for who may not invite', () => {
    panel({ canInvite: false });
    goTo('share-row-team');

    expect(byId('share-invite-open')).toBeNull();
    expect(byId('share-no-invite')).not.toBeNull();
  });
});

describe('open on my phone, signed out', () => {
  it('asks to sign in at once instead of waiting for a code', () => {
    panel({ account: AccountState.SignedOut, pairing: { state: PhoneState.Closed, phones: [] } });
    goTo('share-row-phone');

    expect(byId('share-signin')).not.toBeNull();
    expect(byId('share-qr-off')).toBeNull();
    expect(byId('share-unreachable')).toBeNull();
  });
});
