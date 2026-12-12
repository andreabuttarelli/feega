import type { OrgRole } from '../../../src/lib/org-roles';

export type TeamMember = { userId: string; email: string; name: string | null; role: OrgRole };

export type TeamInvite = { id: string; email: string; role: OrgRole; status: string };

export type TeamDetail = { orgId: string; role: OrgRole; members: TeamMember[]; invites: TeamInvite[] };

export type TeamRequest =
  | { op: 'invite'; email: string; role: string }
  | { op: 'resend_invite' | 'revoke_invite'; invite_id: string }
  | { op: 'set_role'; user_id: string; role: string }
  | { op: 'remove_member'; user_id: string }
  | { op: 'leave' };

export type TeamOutcome = { message: string; orgId: string | null };

type Deps = { base: string; token: () => Promise<string | null>; fetch?: typeof fetch };

const SIGNED_OUT = 'sign in to use teams';
const UNREACHABLE = 'could not reach Feega';
const SENT_BY_MAIL = 'invite sent by email';

const REFUSALS: Record<string, string> = {
  invalid_email: 'that email does not look right',
  already_invited: 'that person is already invited',
  already_member: 'that person is already in the team',
  forbidden: 'your role cannot do that',
  seat_limit: 'no editor seats left. add seats in the web app',
  billing_only: 'an owner or admin must add the seat in the web app',
  free_org_limit_reached: 'you reached the free team limit. upgrade a team in the web app',
  invalid_name: 'give the team a name',
  invalid: 'that invite link is not valid',
  expired: 'that invite expired. ask for a new one',
  used: 'that invite was already used',
  wrong_email: 'that invite was sent to another email'
};

const refusalOf = (payload: { error?: string; message?: string }) => REFUSALS[payload.error ?? ''] ?? payload.message ?? payload.error ?? UNREACHABLE;

export function teamApi({ base, token, fetch: send = fetch }: Deps) {
  async function call(verb: string, path: string, body?: unknown) {
    const bearer = await token();
    if (!bearer) {
      return { ok: false, payload: { error: SIGNED_OUT } as Record<string, any> };
    }
    try {
      const response = await send(`${base}/api/v1${path}`, {
        method: verb,
        headers: { authorization: `Bearer ${bearer}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      return { ok: response.ok, payload: (await response.json().catch(() => ({}))) as Record<string, any> };
    } catch {
      return { ok: false, payload: { error: UNREACHABLE } as Record<string, any> };
    }
  }

  const detail = async (orgId: string): Promise<TeamDetail | null> => {
    const { ok, payload } = await call('GET', `/orgs/${orgId}/team`);
    return ok ? (payload as TeamDetail) : null;
  };

  const run = async (orgId: string, request: TeamRequest): Promise<TeamOutcome> => {
    const { ok, payload } = await call('POST', `/orgs/${orgId}/team`, request);
    if (!ok) {
      return { message: refusalOf(payload), orgId: null };
    }
    const link = payload.email_sent === false ? String(payload.accept_url ?? '') : '';
    return { message: link ? `mail did not go out. share this link: ${link}` : request.op === 'invite' || request.op === 'resend_invite' ? SENT_BY_MAIL : '', orgId };
  };

  const create = async (name: string): Promise<TeamOutcome> => {
    const { ok, payload } = await call('POST', '/orgs', { name });
    return ok ? { message: '', orgId: String(payload.org_id) } : { message: refusalOf(payload), orgId: null };
  };

  const accept = async (token: string): Promise<TeamOutcome> => {
    const { ok, payload } = await call('POST', '/orgs/accept', { token });
    return ok ? { message: '', orgId: String(payload.org_id) } : { message: refusalOf(payload), orgId: null };
  };

  return { detail, run, create, accept };
}

export type TeamApi = ReturnType<typeof teamApi>;
