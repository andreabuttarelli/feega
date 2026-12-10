import { describe, expect, it } from 'vitest';
import { AccountState, ShareState, VisitorKind } from '../messages';
import { runtimeBadgeOf } from './runtime-badge';

const LOCAL = { inCloud: false, account: { state: AccountState.SignedOut }, share: null };
const VISITOR = { role: 'editor' as const, kind: VisitorKind.Member, url: 'https://web.test/app/settings/profile' };
const live = (visitors: number) => ({ state: ShareState.Live, visitors: Array.from({ length: visitors }, (_, n) => ({ userId: `u${n}` })) });

describe('where the app runs', () => {
  it('shows nothing for an app on your own machine', () => {
    expect(runtimeBadgeOf(LOCAL)).toBeNull();
  });

  it('names the host on a relay link', () => {
    const badge = runtimeBadgeOf({ ...LOCAL, account: { state: AccountState.SignedIn, visitor: { ...VISITOR, host: 'Ada' } } });

    expect(badge).toEqual({ label: 'Relaying', colour: 'var(--ui-orange)', tip: "Relaying the app from Ada's device" });
  });

  it('falls back to the host device when the host has no name', () => {
    const badge = runtimeBadgeOf({ ...LOCAL, account: { state: AccountState.SignedOut, visitor: VISITOR } });

    expect(badge?.tip).toBe("Relaying the app from the host's device");
  });

  it('says the app runs in the browser in Feega Cloud', () => {
    expect(runtimeBadgeOf({ ...LOCAL, inCloud: true })).toEqual({ label: 'Web runtime', colour: 'var(--ui-accent)', tip: 'Running in your browser (Feega Cloud)' });
  });

  it('says Live to a host who is sharing, with the people count', () => {
    expect(runtimeBadgeOf({ ...LOCAL, share: live(2) })).toEqual({ label: 'Live', colour: 'var(--ui-orange)', tip: 'Sharing this app live · 2 people' });
    expect(runtimeBadgeOf({ ...LOCAL, share: live(1) })?.tip).toBe('Sharing this app live · 1 person');
  });

  it('shows nothing while a share is only starting or idle', () => {
    expect(runtimeBadgeOf({ ...LOCAL, share: { state: ShareState.Starting, visitors: [] } })).toBeNull();
    expect(runtimeBadgeOf({ ...LOCAL, share: { state: ShareState.Idle, visitors: [] } })).toBeNull();
  });

  it('a visitor is relaying even when the editor around it runs in a browser', () => {
    const account = { state: AccountState.SignedIn, visitor: VISITOR };

    expect(runtimeBadgeOf({ inCloud: true, account, share: null })?.label).toBe('Relaying');
  });
});
