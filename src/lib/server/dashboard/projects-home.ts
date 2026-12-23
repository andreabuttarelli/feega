import type { ProjectCard } from '$lib/projects/card';
import type { Db } from '$lib/server/db/client';
import { planOf } from '$lib/server/cloud/plan';
import { cardOf } from '$lib/server/projects/card-of';
import { carryReadyFor } from '$lib/server/projects/carry-ready';
import { projectsOf } from '$lib/server/projects/list';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';

export async function projectsHome(db: Db, userId: string, chosenOrgId: string | null): Promise<{ projects: ProjectCard[] }> {
  const membership = chooseOrg(await listMemberships(db, userId), chosenOrgId);
  if (!membership) {
    return { projects: [] };
  }

  const entries = await projectsOf(membership.org.id, db);
  const ready = entries.some((entry) => entry.carryReadyAt) ? carryReadyFor((await planOf(db, membership.org.id)).state) : undefined;

  return { projects: entries.map((entry) => cardOf(entry, ready)) };
}
