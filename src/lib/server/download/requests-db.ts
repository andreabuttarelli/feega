import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const REQUESTS_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/download/requests-db.ts'));
const TABLE = 'download_link_requests';
const DAY_MS = 24 * 60 * 60 * 1000;

type Count = PromiseLike<{ count: number | null; error: { message: string } | null }>;
type Table = {
  select: (columns: string, options: { count: 'exact'; head: true }) => { eq: (column: string, value: string) => { gte: (column: string, value: string) => Count } };
  insert: (row: { email: string; ip_hash: string }) => PromiseLike<{ error: { message: string } | null }>;
};

function table(): Table {
  if (!REQUESTS_USE) {
    throw new Error(`${TABLE} service-role use not declared`);
  }

  const db = createServiceRoleDb(REQUESTS_USE) as unknown as { from: (name: typeof TABLE) => Table };
  return db.from(TABLE);
}

async function countSince(column: 'email' | 'ip_hash', value: string, since: string): Promise<number> {
  const { count, error } = await table().select('id', { count: 'exact', head: true }).eq(column, value).gte('created_at', since);
  if (error) {
    throw new Error(error.message);
  }
  return count ?? 0;
}

export async function dbRecentRequests(email: string, ipHash: string) {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const [byEmail, byIp] = await Promise.all([countSince('email', email, since), countSince('ip_hash', ipHash, since)]);
  return { byEmail, byIp };
}

export async function dbRecordRequest(email: string, ipHash: string) {
  const { error } = await table().insert({ email, ip_hash: ipHash });
  if (error) {
    throw new Error(error.message);
  }
}
