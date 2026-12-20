import { can, OrgAction, SHARE_ROLE_CEILING, type OrgRole } from '$lib/org-roles';
import type { VisitorRole } from './sessions';

export enum Admission {
  Admitted = 'admitted',
  NotMember = 'not_member',
  Revoked = 'host_revoked',
  NotPaired = 'not_paired',
  RemoteOff = 'remote_off',
  NotShared = 'not_shared',
  Removed = 'removed_from_host'
}

export type Refusal = Exclude<Admission, Admission.Admitted>;

export type HostFacts = {
  host: { owner_user_id: string; shared: boolean; revoked_at: string | null; paired_at?: string | null; remote_enabled?: boolean };
  userId: string;
  orgRole: OrgRole | null;
  member: { role: VisitorRole; removed_at: string | null } | null;
};

export type Verdict = { admission: Admission.Admitted; role: VisitorRole } | { admission: Refusal };

const DEFAULT_ROLE: VisitorRole = 'editor';

const RANK: Record<VisitorRole, number> = { viewer: 0, editor: 1 };

const REFUSALS: readonly [Refusal, (facts: HostFacts) => boolean][] = [
  [Admission.NotMember, ({ orgRole }) => orgRole === null],
  [Admission.Revoked, ({ host }) => host.revoked_at !== null],
  [Admission.NotPaired, ({ host }) => host.paired_at === null],
  [Admission.RemoteOff, ({ host }) => host.remote_enabled === false],
  [Admission.NotShared, ({ host, userId }) => !host.shared && host.owner_user_id !== userId],
  [Admission.Removed, ({ member }) => Boolean(member?.removed_at)]
];

const lower = (a: VisitorRole, b: VisitorRole): VisitorRole => (RANK[a] <= RANK[b] ? a : b);

export function admit(facts: HostFacts): Verdict {
  const refused = REFUSALS.find(([, applies]) => applies(facts));
  if (refused) {
    return { admission: refused[0] };
  }

  const asked = facts.member?.role ?? DEFAULT_ROLE;

  return { admission: Admission.Admitted, role: lower(asked, SHARE_ROLE_CEILING[facts.orgRole!]) };
}

export function mayManageHost(host: { owner_user_id: string }, userId: string, orgRole: OrgRole | null): boolean {
  return host.owner_user_id === userId || (orgRole !== null && can(orgRole, OrgAction.ManageMembers));
}
