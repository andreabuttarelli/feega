import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bearerOf } from '$lib/server/api/bearer-page';
import { deleteAccount, signedInRecently } from '$lib/server/account/account-server';
import { revokeAppleSignIn } from '$lib/server/account/apple-revoke-env';
import { DeletionOutcome } from '$lib/server/account/delete-account';

const CONFIRM_WORD = 'DELETE';
const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;

export const DELETE: RequestHandler = async ({ request }) => {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const body = (await request.json().catch(() => null)) as { confirm?: unknown; appleCode?: unknown } | null;
  if (!body || body.confirm !== CONFIRM_WORD) {
    return json({ error: 'confirm' }, { status: HTTP_BAD_REQUEST });
  }

  const { user } = bearer;
  if (!signedInRecently(user.last_sign_in_at)) {
    return json({ error: 'reauth' }, { status: HTTP_FORBIDDEN });
  }

  const result = await deleteAccount(user.id);
  if (result.outcome === DeletionOutcome.TransferRequired) {
    return json({ error: 'transfer', orgIds: result.orgIds }, { status: HTTP_CONFLICT });
  }

  await revokeAppleSignIn(typeof body.appleCode === 'string' ? body.appleCode : null);

  return json({ ok: true });
};
