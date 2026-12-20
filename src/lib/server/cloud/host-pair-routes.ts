import { json } from '@sveltejs/kit';
import { can, OrgAction } from '$lib/org-roles';
import { openOrg } from '$lib/server/cli-auth';
import { bodyOf, Http, orgRoleOf, reject } from './access';
import { confirmPairing, PAIRING_TTL_MS, Pairing, startPairing } from './host-pairing';

const MS_PER_SECOND = 1000;

const START_REFUSED: Record<Exclude<Pairing, Pairing.Started | Pairing.Paired | Pairing.UnknownCode | Pairing.Expired>, { error: string; status: Http }> = {
  [Pairing.InvalidKey]: { error: 'invalid_key', status: Http.BadRequest },
  [Pairing.InvalidName]: { error: 'invalid_name', status: Http.BadRequest },
  [Pairing.TooMany]: { error: 'too_many_waiting', status: Http.Conflict }
};

const CONFIRM_REFUSED: Record<Pairing.UnknownCode | Pairing.Expired, { error: string; status: Http }> = {
  [Pairing.UnknownCode]: { error: 'unknown_code', status: Http.NotFound },
  [Pairing.Expired]: { error: 'code_expired', status: Http.Gone }
};

export async function pairStart(request: Request): Promise<Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user, orgId } = opened.call;
  const orgRole = await orgRoleOf(supabase, orgId, user.id);
  if (!orgRole || !can(orgRole, OrgAction.Edit)) {
    return reject('not_allowed', Http.Forbidden);
  }

  const body = await bodyOf(request);
  const started = await startPairing(supabase, { orgId, userId: user.id, name: body.name, publicKey: body.publicKey, platform: body.platform, version: body.version }, new Date());
  if (started.pairing !== Pairing.Started) {
    const { error, status } = START_REFUSED[started.pairing];

    return reject(error, status);
  }

  return json({ id: started.id, code: started.code, expiresIn: PAIRING_TTL_MS / MS_PER_SECOND }, { status: Http.Created });
}

export async function pairConfirm(request: Request): Promise<Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user, orgId } = opened.call;
  const body = await bodyOf(request);
  const confirmed = await confirmPairing(supabase, { orgId, userId: user.id, code: String(body.code ?? ''), remote: body.remote === true }, new Date());
  if (confirmed.pairing !== Pairing.Paired) {
    const { error, status } = CONFIRM_REFUSED[confirmed.pairing];

    return reject(error, status);
  }

  return json({ ok: true, id: confirmed.id }, { status: Http.Ok });
}
