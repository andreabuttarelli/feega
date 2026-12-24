import { createHash } from 'node:crypto';
import { keyPrintOf } from '../../../../packages/share-protocol/src/phone-link';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrgRole } from '$lib/org-roles';
import { Admission, admit } from './host-access';
import { attachTo, type Attach } from './host-attach';
import { hostFor, memberOf, type HostMemberRow, type HostRow } from './host-registry';
import { orgRoleOf } from './access';
import { ONLINE_WINDOW_MS } from './machines';
import { PhoneOutcome } from '$lib/phone/outcome';
import { listMemberships } from '$lib/server/repos/orgs';

export { PhoneOutcome };

type Refusal = Exclude<PhoneOutcome, PhoneOutcome.Ready>;

export type PhoneAnswer = { outcome: PhoneOutcome.Ready; url: string; name: string; platform: string | null } | { outcome: Refusal };

export type Found = { host: HostRow; orgRole: OrgRole | null; member: HostMemberRow | null };

export type PhoneAttachPorts = {
  find: (hostId: string) => Promise<Found | null>;
  attach: (host: HostRow) => Promise<Attach | null>;
};

const REFUSALS: Partial<Record<Admission, Refusal>> = {
  [Admission.NotMember]: PhoneOutcome.OtherAccount,
  [Admission.NotShared]: PhoneOutcome.OtherAccount,
  [Admission.Revoked]: PhoneOutcome.Removed,
  [Admission.NotPaired]: PhoneOutcome.NotReady,
  [Admission.RemoteOff]: PhoneOutcome.AccessOff,
  [Admission.Removed]: PhoneOutcome.OtherAccount
};

const sha256 = (data: Uint8Array) => new Uint8Array(createHash('sha256').update(data).digest());

const matches = (hostKey: string | null | undefined, keyPrint: string): boolean => typeof hostKey === 'string' && keyPrintOf(hostKey, sha256) === keyPrint;

export async function attachPhone({ find, attach }: PhoneAttachPorts, link: { hostId: string; keyPrint: string }, userId: string, now: number): Promise<PhoneAnswer> {
  const found = await find(link.hostId);
  if (!found || found.host.owner_user_id !== userId) {
    return { outcome: PhoneOutcome.OtherAccount };
  }

  const verdict = admit({ host: found.host, userId, orgRole: found.orgRole, member: found.member });
  if (verdict.admission !== Admission.Admitted) {
    return { outcome: REFUSALS[verdict.admission] ?? PhoneOutcome.OtherAccount };
  }
  if (!matches(found.host.public_key, link.keyPrint)) {
    return { outcome: PhoneOutcome.KeyMismatch };
  }

  const seen = found.host.last_seen_at ? Date.parse(found.host.last_seen_at) : 0;
  if (now - seen > ONLINE_WINDOW_MS) {
    return { outcome: PhoneOutcome.Offline };
  }

  const attached = await attach(found.host);
  if (!attached) {
    return { outcome: PhoneOutcome.Unavailable };
  }

  return matches(attached.hostKey, link.keyPrint) ? { outcome: PhoneOutcome.Ready, url: attached.url, name: found.host.name, platform: found.host.platform } : { outcome: PhoneOutcome.KeyMismatch };
}

export function phoneAttachPorts(db: SupabaseClient, userId: string): PhoneAttachPorts {
  return {
    find: async (hostId) => {
      for (const { org } of await listMemberships(db as never, userId)) {
        const host = await hostFor(db, hostId, org.id);
        if (host) {
          return { host, orgRole: await orgRoleOf(db, org.id, userId), member: await memberOf(db, host.id, userId) };
        }
      }

      return null;
    },
    attach: (host) => attachTo(db, host, userId, 'editor')
  };
}
