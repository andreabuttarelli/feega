import { describe, expect, it, vi } from 'vitest';
import { FoundVia, Role, Setting, startFor, TeamSize } from '../../../src/lib/onboarding/profile';
import { emptyProfileFile, memoryProfileStore, type ProfileFile } from './profile-store';
import { profileHost, REASK_AFTER_MS, type InviteResult, type ProfileApi, type ProfileView } from './onboarding-profile';

const view = (over: Partial<ProfileView> = {}): ProfileView => ({ pending: true, answered: false, ask: false, orgId: 'org1', canInvite: true, roles: ['developer', 'content_editor'], start: startFor(null), max: 5, ...over });

const DAY_MS = 24 * 60 * 60 * 1000;
const START = 1_800_000_000_000;

type Setup = { signedIn?: boolean; api?: Partial<ProfileApi>; noApi?: boolean; file?: Partial<ProfileFile> };

function setup(over: Setup = {}) {
  const shown: (ProfileView | null)[] = [];
  const invited: InviteResult[][] = [];
  const answered: unknown[] = [];
  const skipped: number[] = [];
  const clock = { now: START, signedIn: over.signedIn ?? true };
  const store = memoryProfileStore({ ...emptyProfileFile(), ...over.file });
  const api: ProfileApi = {
    onboarding: vi.fn(async () => view()),
    answerOnboarding: vi.fn(async () => view({ pending: false, answered: true })),
    skipOnboarding: vi.fn(async () => view({ pending: false })),
    inviteTeam: vi.fn(async (_org, email) => ({ email, ok: true })),
    ...over.api
  };
  const host = profileHost({
    api: over.noApi ? undefined : api,
    signedIn: async () => clock.signedIn,
    store,
    now: () => clock.now,
    shown: (next) => void shown.push(next),
    invited: (results) => void invited.push(results),
    onanswered: (answers) => void answered.push(answers),
    onskipped: () => void skipped.push(clock.now)
  });

  return { host, shown, invited, answered, skipped, api, store, clock };
}

const DESIGNER = { role: Role.Designer, setting: Setting.Personal, teamSize: null, foundVia: null };

describe('profileHost.show', () => {
  it('shows the view of a signed-in account', async () => {
    const { host, shown } = setup();

    await host.show();

    expect(shown).toEqual([view({ ask: true })]);
  });

  it('asks a signed-out editor too, without asking the server', async () => {
    const { host, shown, api } = setup({ signedIn: false });

    await host.show();

    expect(shown[0]).toMatchObject({ ask: true, canInvite: false });
    expect(api.onboarding).not.toHaveBeenCalled();
  });

  it('asks while the server fails or has no such endpoint', async () => {
    const failing = setup({ api: { onboarding: async () => Promise.reject(new Error('down')) } });
    const missing = setup({ noApi: true });

    await failing.host.show();
    await missing.host.show();

    expect(failing.shown[0]).toMatchObject({ ask: true });
    expect(missing.shown[0]).toMatchObject({ ask: true });
  });

  it('does not ask an account that already answered on the server', async () => {
    const { host, shown, store } = setup({ api: { onboarding: async () => view({ pending: false, answered: true }) } });

    await host.show();

    expect(shown[0]).toMatchObject({ ask: false });
    expect((await store.read()).synced).toBe(true);
  });
});

describe('profileHost answers while signed out', () => {
  it('keeps the answers on this machine and stops asking', async () => {
    const { host, shown, store, api, answered } = setup({ signedIn: false });

    await host.answer({ role: 'designer', setting: 'personal' });

    expect((await store.read()).answers).toEqual(DESIGNER);
    expect(shown.at(-1)).toMatchObject({ ask: false });
    expect(api.answerOnboarding).not.toHaveBeenCalled();
    expect(answered).toEqual([DESIGNER]);
  });

  it('keeps the team size and how they found Feega', async () => {
    const { host, store } = setup({ signedIn: false });

    await host.answer({ role: 'product', setting: 'agency', teamSize: '11-50', foundVia: 'ai' });

    expect((await store.read()).answers).toEqual({ role: Role.Product, setting: Setting.Agency, teamSize: TeamSize.Medium, foundVia: FoundVia.Ai });
  });

  it('ignores answers that are not on the list', async () => {
    const { host, store, answered } = setup({ signedIn: false });

    await host.answer({ role: 'astronaut', setting: 'personal' });

    expect((await store.read()).answers).toBeNull();
    expect(answered).toEqual([]);
  });
});

describe('profileHost sync on sign-in', () => {
  it('sends the stored answers once the account is signed in, then marks them synced', async () => {
    const { host, api, store, clock } = setup({ signedIn: false });
    await host.answer({ role: 'designer', setting: 'agency', teamSize: '51-200', foundVia: 'search' });

    clock.signedIn = true;
    await host.show();

    expect(api.answerOnboarding).toHaveBeenCalledWith({ role: 'designer', setting: 'agency', teamSize: '51-200', foundVia: 'search' });
    expect((await store.read()).synced).toBe(true);
  });

  it('sends them only once', async () => {
    let held = false;
    const onboarding = async () => view({ pending: !held, answered: held });
    const answerOnboarding = vi.fn(async () => ((held = true), view({ pending: false, answered: true })));
    const { host, api, clock } = setup({ signedIn: false, api: { onboarding, answerOnboarding } });
    await host.answer({ role: 'designer', setting: 'personal' });
    clock.signedIn = true;

    await host.show();
    await host.show();

    expect(api.answerOnboarding).toHaveBeenCalledOnce();
  });

  it('does not overwrite the answers already on the server', async () => {
    const { host, api, store } = setup({ file: { answers: DESIGNER }, api: { onboarding: async () => view({ pending: false, answered: true }) } });

    await host.show();

    expect(api.answerOnboarding).not.toHaveBeenCalled();
    expect((await store.read()).synced).toBe(true);
  });

  it('keeps them to send later when the server refuses', async () => {
    const { host, store, shown } = setup({ file: { answers: DESIGNER }, api: { answerOnboarding: async () => Promise.reject(new Error('down')) } });

    await host.show();

    expect((await store.read()).synced).toBe(false);
    expect(shown[0]).toMatchObject({ ask: false });
  });

  it('sends the answers given while already signed in', async () => {
    const { host, api, store } = setup();

    await host.answer({ role: 'founder', setting: 'startup' });

    expect(api.answerOnboarding).toHaveBeenCalledWith({ role: 'founder', setting: 'startup', teamSize: undefined, foundVia: undefined });
    expect((await store.read()).synced).toBe(true);
  });
});

describe('profileHost asks once more, never a third time', () => {
  it('does not ask again right after a skip', async () => {
    const { host, shown, skipped } = setup({ signedIn: false });

    await host.skip();

    expect(skipped).toHaveLength(1);
    expect(shown.at(-1)).toMatchObject({ ask: false });
  });

  it('asks again after a week to those who skipped', async () => {
    const { host, shown, clock } = setup({ signedIn: false });
    await host.skip();

    clock.now += REASK_AFTER_MS - DAY_MS;
    await host.show();
    expect(shown.at(-1)).toMatchObject({ ask: false });

    clock.now += DAY_MS;
    await host.show();
    expect(shown.at(-1)).toMatchObject({ ask: true });
  });

  it('never asks after the second skip', async () => {
    const { host, shown, clock } = setup({ signedIn: false });
    await host.skip();
    clock.now += REASK_AFTER_MS;
    await host.skip();

    clock.now += 365 * DAY_MS;
    await host.show();

    expect(shown.at(-1)).toMatchObject({ ask: false });
  });

  it('asks again right away an account that skipped on the server before this version', async () => {
    const { host, shown } = setup({ api: { onboarding: async () => view({ pending: false, answered: false }) } });

    await host.show();

    expect(shown[0]).toMatchObject({ ask: true });
  });

  it('asks that account only once more', async () => {
    const { host, shown, clock } = setup({ api: { onboarding: async () => view({ pending: false, answered: false }) } });
    await host.show();
    await host.skip();

    clock.now += 365 * DAY_MS;
    await host.show();

    expect(shown.at(-1)).toMatchObject({ ask: false });
  });

  it('tells the server about the skip', async () => {
    const { host, api } = setup();

    await host.skip();

    expect(api.skipOnboarding).toHaveBeenCalledOnce();
  });
});

describe('profileHost.invite', () => {
  it('invites each address once, up to the limit, with an allowed role', async () => {
    const { host, invited, api } = setup();
    await host.show();

    await host.invite({ emails: 'a@x.co, A@x.co b@x.co c@x.co d@x.co e@x.co f@x.co', role: 'content_editor' });

    expect(api.inviteTeam).toHaveBeenCalledTimes(5);
    expect(api.inviteTeam).toHaveBeenCalledWith('org1', 'b@x.co', 'content_editor');
    expect(invited[0].every((result) => result.ok)).toBe(true);
  });

  it('falls back to developer for a role the answers do not offer', async () => {
    const { host, api } = setup();
    await host.show();

    await host.invite({ emails: 'a@x.co', role: 'admin' });

    expect(api.inviteTeam).toHaveBeenCalledWith('org1', 'a@x.co', 'developer');
  });

  it('reports a refused address and goes on with the next', async () => {
    const inviteTeam = vi.fn(async (_org: string, email: string): Promise<InviteResult> => {
      if (email === 'a@x.co') {
        throw new Error('Free teams have 1 editor.');
      }
      return { email, ok: true };
    });
    const { host, invited } = setup({ api: { inviteTeam } });
    await host.show();

    await host.invite({ emails: 'a@x.co b@x.co', role: 'developer' });

    expect(invited[0]).toEqual([
      { email: 'a@x.co', ok: false, message: 'Free teams have 1 editor.' },
      { email: 'b@x.co', ok: true }
    ]);
  });

  it('invites nobody before the view is known, when signed out, or when the account cannot invite', async () => {
    const early = setup();
    const signedOut = setup({ signedIn: false });
    const viewer = setup({ api: { onboarding: async () => view({ canInvite: false }) } });
    await signedOut.host.show();
    await viewer.host.show();

    await early.host.invite({ emails: 'a@x.co', role: 'developer' });
    await signedOut.host.invite({ emails: 'a@x.co', role: 'developer' });
    await viewer.host.invite({ emails: 'a@x.co', role: 'developer' });

    expect(early.api.inviteTeam).not.toHaveBeenCalled();
    expect(signedOut.api.inviteTeam).not.toHaveBeenCalled();
    expect(viewer.api.inviteTeam).not.toHaveBeenCalled();
  });
});
