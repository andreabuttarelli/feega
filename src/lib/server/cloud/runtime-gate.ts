import type { RequestEvent } from '@sveltejs/kit';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg, ORG_COOKIE } from '$lib/server/tenancy/context';
import { runtimeOpen } from './plan';

type Viewer = { email?: string | null; id: string };

export async function runtimeVisible(event: Pick<RequestEvent, 'cookies' | 'locals'>, user: Viewer): Promise<boolean> {
  const db = await event.locals.db();
  const membership = db ? chooseOrg(await listMemberships(db, user.id), event.cookies.get(ORG_COOKIE) ?? null) : null;

  return runtimeOpen({ email: user.email, orgId: membership?.org.id ?? null });
}
