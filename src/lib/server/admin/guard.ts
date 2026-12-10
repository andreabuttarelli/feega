import { error, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { isAdmin } from './admins';

const SEE_OTHER = 303;
const NOT_FOUND = 404;

export async function requireAdmin(safeGetSession: () => Promise<{ user: { email?: string | null } | null }>) {
  const { user } = await safeGetSession();
  if (!user) {
    throw redirect(SEE_OTHER, '/login');
  }
  if (!isAdmin(user.email, env.ADMIN_EMAILS)) {
    throw error(NOT_FOUND);
  }

  return user;
}
