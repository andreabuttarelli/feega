import { openOrg, type OrgCall } from '$lib/server/cli-auth';
import { Http, orgRoleOf, reject } from './access';
import { Admission, admit, mayManageHost, type Refusal } from './host-access';
import { hostFor, memberOf, type HostRow } from './host-registry';
import type { VisitorRole } from './sessions';

const REFUSED_WITH: Record<Refusal, { status: Http; error: string }> = {
  [Admission.NotMember]: { status: Http.NotFound, error: 'host_not_found' },
  [Admission.Revoked]: { status: Http.Gone, error: 'host_revoked' },
  [Admission.NotPaired]: { status: Http.Conflict, error: 'not_paired' },
  [Admission.RemoteOff]: { status: Http.Forbidden, error: 'remote_off' },
  [Admission.NotShared]: { status: Http.Forbidden, error: 'not_shared' },
  [Admission.Removed]: { status: Http.Forbidden, error: 'removed_from_host' }
};

export type HostCall = { call: OrgCall; host: HostRow; role: VisitorRole };

export async function openHostCall(request: Request, id: string): Promise<HostCall | Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { call } = opened;
  const host = await hostFor(call.supabase, id, call.orgId);
  if (!host) {
    return reject(REFUSED_WITH[Admission.NotMember].error, REFUSED_WITH[Admission.NotMember].status);
  }

  const verdict = admit({ host, userId: call.user.id, orgRole: await orgRoleOf(call.supabase, call.orgId, call.user.id), member: await memberOf(call.supabase, host.id, call.user.id) });
  if (verdict.admission !== Admission.Admitted) {
    const { error, status } = REFUSED_WITH[verdict.admission];

    return reject(error, status);
  }

  return { call, host, role: verdict.role };
}

export type ManageCall = { call: OrgCall; host: HostRow };

export async function openHostManage(request: Request, id: string): Promise<ManageCall | Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { call } = opened;
  const host = await hostFor(call.supabase, id, call.orgId);
  if (!host) {
    return reject(REFUSED_WITH[Admission.NotMember].error, REFUSED_WITH[Admission.NotMember].status);
  }

  const orgRole = await orgRoleOf(call.supabase, call.orgId, call.user.id);

  return mayManageHost(host, call.user.id, orgRole) ? { call, host } : reject('not_allowed', Http.Forbidden);
}
