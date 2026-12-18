import { answersOf, emailsOf, MAX_TEAM_INVITES, startFor, type Answers, type StartCard } from '../../../src/lib/onboarding/profile';
import { OrgRoleName, type OrgRole } from '../../../src/lib/org-roles';
import type { ProfileFile, ProfileStore } from './profile-store';

export type ProfileView = { pending: boolean; answered: boolean; ask: boolean; orgId: string; canInvite: boolean; roles: OrgRole[]; start: StartCard; max: number };

export type InviteResult = { email: string; ok: boolean; message?: string };

export type AnswerInput = { role: string; setting: string; teamSize?: string; foundVia?: string };

export type ProfileApi = {
  onboarding: () => Promise<ProfileView>;
  answerOnboarding: (input: AnswerInput) => Promise<ProfileView>;
  skipOnboarding: () => Promise<ProfileView>;
  inviteTeam: (orgId: string, email: string, role: string) => Promise<InviteResult>;
};

export type ProfileHostDeps = {
  api: Partial<ProfileApi> | undefined;
  signedIn: () => Promise<boolean>;
  store: ProfileStore;
  now: () => number;
  shown: (view: ProfileView | null) => unknown;
  invited: (results: InviteResult[]) => unknown;
  onanswered: (answers: Answers) => unknown;
  onskipped: () => unknown;
};

export const REASK_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const FIRST_ASK = 0;
const SECOND_ASK = 1;
const ALREADY_ASKED_LONG_AGO = 0;

const SIGNED_OUT: ProfileView = { pending: false, answered: false, ask: false, orgId: '', canInvite: false, roles: [], start: startFor(null), max: MAX_TEAM_INVITES };

const inputOf = (answers: Answers): AnswerInput => ({ role: answers.role, setting: answers.setting, teamSize: answers.teamSize ?? undefined, foundVia: answers.foundVia ?? undefined });

export function profileHost({ api, signedIn, store, now, shown, invited, onanswered, onskipped }: ProfileHostDeps) {
  let current: ProfileView | null = null;

  function due(file: ProfileFile): boolean {
    if (file.answers || file.synced) {
      return false;
    }

    return file.asks === FIRST_ASK || (file.asks === SECOND_ASK && now() - (file.askedAt ?? ALREADY_ASKED_LONG_AGO) >= REASK_AFTER_MS);
  }

  async function reconcile(file: ProfileFile, server: ProfileView): Promise<{ file: ProfileFile; server: ProfileView }> {
    if (server.answered) {
      return { file: { ...file, synced: true }, server };
    }

    if (file.answers && api?.answerOnboarding) {
      const saved = await api.answerOnboarding(inputOf(file.answers)).catch(() => null);

      return saved ? { file: { ...file, synced: true }, server: saved } : { file, server };
    }

    if (!server.pending && file.asks === FIRST_ASK && !file.answers) {
      return { file: { ...file, asks: SECOND_ASK, askedAt: ALREADY_ASKED_LONG_AGO }, server };
    }

    return { file, server };
  }

  async function show(): Promise<void> {
    let file = await store.read();
    let server = !api?.onboarding || !(await signedIn()) ? null : await api.onboarding().catch(() => null);

    if (server) {
      const settled = await reconcile(file, server);
      file = settled.file;
      server = settled.server;
      await store.write(file);
    }

    current = server;
    await shown({ ...(server ?? SIGNED_OUT), ask: due(file) });
  }

  async function answer(input: AnswerInput): Promise<void> {
    const answers = answersOf(input);
    if (!answers) {
      return;
    }

    await store.write({ ...(await store.read()), answers, synced: false });
    await onanswered(answers);
    await show();
  }

  async function skip(): Promise<void> {
    const file = await store.read();

    await store.write({ ...file, asks: file.asks + 1, askedAt: now() });
    await onskipped();

    if (file.asks === FIRST_ASK && (await signedIn())) {
      await api?.skipOnboarding?.().catch(() => null);
    }

    await show();
  }

  async function invite(input: { emails: string; role: string }): Promise<void> {
    if (!current?.canInvite || !api?.inviteTeam) {
      return;
    }

    const role = current.roles.find((candidate) => candidate === input.role) ?? OrgRoleName.Developer;
    const results: InviteResult[] = [];
    for (const email of emailsOf(input.emails)) {
      results.push(await api.inviteTeam(current.orgId, email, role).catch((e: Error) => ({ email, ok: false, message: e.message })));
    }

    await invited(results);
  }

  return { show, answer, skip, invite };
}
