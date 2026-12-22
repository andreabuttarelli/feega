import type { SupabaseClient } from '@supabase/supabase-js';
import { existingAccountEmail, sendEmail, signupConfirmEmail } from '$lib/server/email';
import type { Locale } from '$lib/i18n/locale';
import { PROVEN_MARK } from './old-account';
import type { ResendDeps, SignupAdmin, SignupDeps } from './signup';

const ALREADY = /already|registered|exists|duplicate/i;
const MAIL_MARK = 'confirm_mail_at';

export function signupAdmin(client: SupabaseClient): SignupAdmin {
  const { admin } = client.auth;

  return {
    async createUser({ email, password }) {
      const { data, error } = await admin.createUser({ email, password, email_confirm: false });
      if (error) {
        return { userId: null, exists: ALREADY.test(error.message), error: error.message };
      }

      return { userId: data?.user?.id ?? null, exists: false, error: null };
    },
    async generateLink(input) {
      const { data, error } = await admin.generateLink(input);

      return { hashedToken: data?.properties?.hashed_token ?? null, error: error?.message ?? null };
    },
    deleteUser: async (id) => void (await admin.deleteUser(id))
  };
}

export function resendAdmin(client: SupabaseClient): ResendDeps['admin'] {
  const { admin } = client.auth;

  return {
    async recoveryLink(email) {
      const { data, error } = await admin.generateLink({ type: 'recovery', email });
      const token = data?.properties?.hashed_token;
      if (error || !token || !data?.user) {
        return null;
      }
      const marked = Number(data.user.app_metadata?.[MAIL_MARK]);

      return { hashedToken: token, userId: data.user.id, lastSentAt: Number.isFinite(marked) && marked > 0 ? marked : null };
    },
    markSent: async (userId, at) => void (await admin.updateUserById(userId, { app_metadata: { [MAIL_MARK]: at } }))
  };
}

export async function markProven(client: SupabaseClient, userId: string, extra: { password?: string } = {}): Promise<void> {
  await client.auth.admin.updateUserById(userId, { ...extra, app_metadata: { [PROVEN_MARK]: Date.now() } });
}

export function authMail(locale: Locale, base: string): SignupDeps['mail'] {
  return {
    confirm: async (to, url) => sendEmail({ to, ...signupConfirmEmail(locale, url, base) }),
    existing: async (to, url) => sendEmail({ to, ...existingAccountEmail(locale, url, base) })
  };
}
