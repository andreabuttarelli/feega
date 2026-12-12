import { requireAdmin } from '$lib/server/admin/guard';
import { isMissingTable } from '$lib/server/db/missing-table';
import { crmRepo } from './supabase-repo';

type Session = () => Promise<{ user: { id: string; email?: string | null } | null }>;

export async function crmOrg(safeGetSession: Session) {
  const user = await requireAdmin(safeGetSession);

  return crmRepo.orgIdOf(user.id);
}

export async function orUnavailable<Loaded extends object>(load: () => Promise<Loaded>): Promise<(Loaded & { unavailable: false }) | { unavailable: true }> {
  try {
    return { ...(await load()), unavailable: false };
  } catch (error) {
    if (!isMissingTable(error)) {
      throw error;
    }

    return { unavailable: true };
  }
}

export const formOf = async (request: Request) => {
  const data = await request.formData();

  return { data, form: new URLSearchParams([...data.entries()].filter(([, value]) => typeof value === 'string').map(([name, value]) => [name, String(value)])) };
};
