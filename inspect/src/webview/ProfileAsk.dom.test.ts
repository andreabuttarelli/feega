import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startFor } from '../../../src/lib/onboarding/profile';
import type { ProfileView } from '../host/onboarding-profile';
import ProfileAsk from './ProfileAsk.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const SIGNED_OUT: ProfileView = { pending: false, answered: false, ask: true, orgId: '', canInvite: false, roles: [], start: startFor(null), max: 5 };

const card = (view: ProfileView | null) => {
  const calls = { onanswer: vi.fn(), onskip: vi.fn() };
  mounted = mount(ProfileAsk, { target: document.body, props: { view, ...calls } });
  flushSync();

  return calls;
};

const id = (name: string) => document.querySelector(`[data-testid="${name}"]`) as HTMLButtonElement | null;
const tap = (name: string) => (id(name)!.click(), flushSync());

describe('the profile card', () => {
  it('is shown to a signed-out editor when the host says to ask', () => {
    card(SIGNED_OUT);

    expect(id('profile-ask')).not.toBeNull();
    expect(id('profile-role-developer')).not.toBeNull();
  });

  it('is shown to a signed-in account too', () => {
    card({ ...SIGNED_OUT, orgId: 'org1', canInvite: true });

    expect(id('profile-ask')).not.toBeNull();
  });

  it.each([[null], [{ ...SIGNED_OUT, ask: false }]])('is not shown for %j', (view) => {
    card(view);

    expect(id('profile-ask')).toBeNull();
  });

  it('sends the answers after the steps and Done', () => {
    const { onanswer } = card(SIGNED_OUT);

    tap('profile-role-founder');
    tap('profile-setting-startup');
    tap('profile-done');

    expect(onanswer).toHaveBeenCalledWith({ role: 'founder', setting: 'startup', teamSize: undefined, foundVia: undefined });
  });

  it('can be skipped', () => {
    const { onskip } = card(SIGNED_OUT);

    tap('profile-skip');

    expect(onskip).toHaveBeenCalledOnce();
  });
});
