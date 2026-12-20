import { fail, type ActionFailure, type RequestEvent } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrgRole } from '$lib/org-roles';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { currentTeam, signedInUser } from '$lib/server/team/page';
import { Http } from './access';
import { mayManageHost } from './host-access';
import { removeHostMember, revokeHost } from './host-live';
import { hostFor, type HostRow } from './host-registry';
import { confirmPairing, Pairing } from './host-pairing';
import { listMachines, machineName, renameHost, setHostRemote, type Machine } from './machines';

export enum MachineOp {
  Rename = 'rename',
  RemoveMember = 'removeMember',
  Revoke = 'revoke',
  Remote = 'remote',
  Pair = 'pair'
}

export type MachinesPageData = { org: { id: string; name: string }; machines: Machine[] };
export type MachineDone = { done: MachineOp };
export type MachineFailed = { error: string; op: MachineOp };

type Ctx = { db: SupabaseClient; userId: string; orgId: string; orgRole: OrgRole; host: HostRow; form: FormData };
type HostOp = Exclude<MachineOp, MachineOp.Pair>;
type Run = (ctx: Ctx) => Promise<MachineFailed['error'] | null>;

const text = (form: FormData, key: string) => String(form.get(key) ?? '');

const RUNS: Record<HostOp, Run> = {
  [MachineOp.Rename]: async ({ db, host, form }) => {
    const name = machineName(form.get('name'));
    if (!name) {
      return 'invalid_name';
    }
    await renameHost(db, host, name);

    return null;
  },
  [MachineOp.RemoveMember]: async ({ db, host, form }) => {
    const userId = text(form, 'userId');
    if (userId === host.owner_user_id) {
      return 'cannot_remove_owner';
    }
    await removeHostMember(db, host, userId);

    return null;
  },
  [MachineOp.Revoke]: async ({ db, host }) => {
    await revokeHost(db, host);

    return null;
  },
  [MachineOp.Remote]: async ({ db, host, userId, form }) => {
    if (host.owner_user_id !== userId) {
      return 'not_allowed';
    }
    await setHostRemote(db, host, text(form, 'on') === 'true');

    return null;
  }
};

const REFUSAL_STATUS: Record<string, Http> = {
  not_found: Http.NotFound,
  not_allowed: Http.Forbidden,
  invalid_name: Http.BadRequest,
  cannot_remove_owner: Http.BadRequest,
  unknown_code: Http.NotFound,
  code_expired: Http.Gone
};

export async function loadMachinesPage(event: Pick<RequestEvent, 'locals' | 'cookies'>): Promise<MachinesPageData> {
  const { db, user } = await signedInUser(event);
  const { membership } = await currentTeam(db, user, event.cookies.get(ORG_COOKIE) ?? null);
  const { org, role } = membership;
  const machines = await listMachines(db as unknown as SupabaseClient, { orgId: org.id, userId: user.id, orgRole: role }, new Date());

  return { org: { id: org.id, name: org.name }, machines };
}

export const runMachineAction =
  (op: HostOp) =>
  async (event: RequestEvent): Promise<MachineDone | ActionFailure<MachineFailed>> => {
    const { db, user } = await signedInUser(event);
    const { membership } = await currentTeam(db, user, event.cookies.get(ORG_COOKIE) ?? null);
    const form = await event.request.formData();
    const client = db as unknown as SupabaseClient;
    const host = await hostFor(client, text(form, 'id'), membership.org.id);

    const refusal = !host ? 'not_found' : !mayManageHost(host, user.id, membership.role) ? 'not_allowed' : await RUNS[op]({ db: client, userId: user.id, orgId: membership.org.id, orgRole: membership.role, host, form });

    return refusal ? fail(REFUSAL_STATUS[refusal], { error: refusal, op }) : { done: op };
  };

const PAIR_REFUSAL: Record<Pairing.UnknownCode | Pairing.Expired, string> = { [Pairing.UnknownCode]: 'unknown_code', [Pairing.Expired]: 'code_expired' };

export async function runPairAction(event: RequestEvent): Promise<MachineDone | ActionFailure<MachineFailed>> {
  const { db, user } = await signedInUser(event);
  const { membership } = await currentTeam(db, user, event.cookies.get(ORG_COOKIE) ?? null);
  const form = await event.request.formData();
  const confirmed = await confirmPairing(db as unknown as SupabaseClient, { orgId: membership.org.id, userId: user.id, code: text(form, 'code'), remote: form.get('remote') === 'on' }, new Date());
  if (confirmed.pairing !== Pairing.Paired) {
    return fail(REFUSAL_STATUS[PAIR_REFUSAL[confirmed.pairing]], { error: PAIR_REFUSAL[confirmed.pairing], op: MachineOp.Pair });
  }

  return { done: MachineOp.Pair };
}
