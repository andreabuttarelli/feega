import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProjectCard } from '$lib/projects/card';
import type { Db } from '$lib/server/db/client';
import { pictureUrls } from '$lib/server/project-pictures/picture';
import { cardOf } from '$lib/server/projects/card-of';
import { projectsOf } from '$lib/server/projects/list';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';

export async function projectsHome(db: Db, userId: string, chosenOrgId: string | null): Promise<{ projects: ProjectCard[] }> {
  const membership = chooseOrg(await listMemberships(db, userId), chosenOrgId);
  if (!membership) {
    return { projects: [] };
  }

  const entries = await projectsOf(membership.org.id, db);
  const links = await pictureUrls(
    db as unknown as SupabaseClient,
    entries.map((entry) => ({ id: entry.id, orgId: membership.org.id, kind: entry.picture.kind, at: entry.picture.at, off: entry.picture.off }))
  ).catch(() => new Map());

  return { projects: entries.map((entry) => cardOf(entry, links.get(entry.id) ?? null)) };
}
