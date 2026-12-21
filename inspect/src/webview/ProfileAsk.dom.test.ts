import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startFor } from '../../../src/lib/onboarding/profile';
import type { ProfileView } from '../host/onboarding-profile';
import ProfileAsk from './ProfileAsk.svelte';

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const SIGNED_OUT: ProfileView = { pending: false, answered: false, ask: true, orgId: '', canInvite: false, roles: [], start: startFor(null), max: 5 };

const IDLE_MS = 2000;

const card = (view: ProfileView | null, edited = true, extra: { editing?: boolean; pointerAt?: number } = {}) => {
  const calls = { onanswer: vi.fn(), onskip: vi.fn() };
  mounted = mount(ProfileAsk, { target: document.body, props: { view, edited, ...extra, ...calls } });
  flushSync();
  vi.advanceTimersByTime(IDLE_MS);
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

  it('waits for the first edit, so it never covers the panel while the user is still looking', () => {
    card(SIGNED_OUT, false);

    expect(id('profile-ask')).toBeNull();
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

  it('never takes focus from the frame when it appears', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frame.focus();
    const held = document.activeElement;

    card(SIGNED_OUT);

    expect(id('profile-ask')).not.toBeNull();
    expect(document.activeElement).toBe(held);
    expect(document.querySelector('[autofocus]')).toBeNull();
  });

  it('stays closed during an active text edit', () => {
    card(SIGNED_OUT, true, { editing: true });

    expect(id('profile-ask')).toBeNull();
  });

  it('waits for the pointer to be idle', () => {
    mounted = mount(ProfileAsk, { target: document.body, props: { view: SIGNED_OUT, edited: true, pointerAt: 0, onanswer: vi.fn(), onskip: vi.fn() } });
    flushSync();
    vi.advanceTimersByTime(IDLE_MS - 1);
    flushSync();

    expect(id('profile-ask')).toBeNull();

    vi.advanceTimersByTime(1);
    flushSync();

    expect(id('profile-ask')).not.toBeNull();
  });
});
