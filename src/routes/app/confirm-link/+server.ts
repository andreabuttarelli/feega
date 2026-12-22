import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appOrigin } from '$lib/server/app-url';
import { emailUnproven } from '$lib/server/auth/old-account';
import { ResendResult, resendConfirm } from '$lib/server/auth/signup';
import { authMail, resendAdmin } from '$lib/server/auth/signup-adapters';
import { emailLocale } from '$lib/server/email-i18n';
import { createAdminClient } from '$lib/server/supabase-admin';

const UNAUTHORIZED = 401;
const PROVEN = 'proven';

export const POST: RequestHandler = async ({ url, request, locals: { safeGetSession } }) => {
  const { user } = await safeGetSession();
  if (!user?.email) {
    return json({ error: 'signed_out' }, { status: UNAUTHORIZED });
  }

  if (!emailUnproven(user)) {
    return json({ result: PROVEN });
  }

  const base = appOrigin(url);
  const locale = emailLocale(request.headers.get('accept-language')?.slice(0, 2));
  const result = await resendConfirm({ admin: resendAdmin(createAdminClient()), mail: authMail(locale, base), base, now: Date.now }, user.email);

  return json({ result: result === ResendResult.MailFailed ? 'failed' : result });
};
