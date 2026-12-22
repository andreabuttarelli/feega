import { error, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { isAdmin } from './admins';

const SEE_OTHER = 303;
const NOT_FOUND = 404;

export async function requireAdmin<User extends { email?: string | null; email_confirmed_at?: string | null }>(safeGetSession: () => Promise<{ user: User | null }>) {
  const { user } = await safeGetSession();
  if (!user) {
    throw redirect(SEE_OTHER, '/login');
  }
  if (!user.email_confirmed_at || !isAdmin(user.email, env.ADMIN_EMAILS)) {
    throw error(NOT_FOUND);
  }

  return user;
}
