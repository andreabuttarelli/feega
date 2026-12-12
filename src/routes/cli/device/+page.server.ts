import { fail, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { cliSessionOf } from '$lib/server/cli-session';
import type { Actions, PageServerLoad } from './$types';
import { ApproveResult, approveDevice } from '$lib/server/cli-device';
import { dbDeviceStore } from '$lib/server/cli-device-db';
import { RETURN_PARAM } from '$lib/return-path';

enum Http {
  BadRequest = 400,
  Unauthorized = 401,
  ServerError = 500
}

const CODE_PARAM = 'code';
const MS_PER_SECOND = 1000;

const FAILURE_OF: Record<Exclude<ApproveResult, ApproveResult.Approved>, string> = {
  [ApproveResult.Unknown]: 'That code does not match a waiting terminal. Check it and try again.',
  [ApproveResult.Expired]: 'That code expired. Run the sign-in again in your terminal.'
};

export const load: PageServerLoad = async ({ url, locals: { safeGetSession } }) => {
  const code = url.searchParams.get(CODE_PARAM) ?? '';
  const { session, user } = await safeGetSession();
  if (!session || !user) {
    throw redirect(303, `/login?${RETURN_PARAM}=${encodeURIComponent(`${url.pathname}${code ? `?${CODE_PARAM}=${code}` : ''}`)}`);
  }

  return { email: user.email ?? '', code };
};

export const actions: Actions = {
  approve: async ({ request, locals: { safeGetSession } }) => {
    const { session, user } = await safeGetSession();
    if (!session || !user) {
      return fail(Http.Unauthorized, { error: 'Sign in first.' });
    }

    const secret = env.RELAY_SIGNING_SECRET;
    if (!secret) {
      return fail(Http.ServerError, { error: 'Sign-in by code is not available right now.' });
    }

    const userCode = String((await request.formData()).get('user_code') ?? '');
    const tokens = await cliSessionOf({ access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at ?? 0 }, user.email);
    const result = await approveDevice(dbDeviceStore, { userCode, session: tokens, secret, now: Math.floor(Date.now() / MS_PER_SECOND) });

    return result === ApproveResult.Approved ? { approved: true } : fail(Http.BadRequest, { error: FAILURE_OF[result] });
  }
};
