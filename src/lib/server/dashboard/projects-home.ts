import type { ProjectCard } from '$lib/projects/card';
import type { Db } from '$lib/server/db/client';
import { PlanState, planOf } from '$lib/server/cloud/plan';
import { cardOf } from '$lib/server/projects/card-of';
import { carryReadyFor } from '$lib/server/projects/carry-ready';
import { projectsOf } from '$lib/server/projects/list';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';

export type HomeData = { projects: ProjectCard[]; subscribed: boolean };

const PAID: ReadonlySet<PlanState> = new Set([PlanState.TeamPaid, PlanState.CloudPaid, PlanState.Bypass]);

export async function projectsHome(db: Db, userId: string, chosenOrgId: string | null): Promise<HomeData> {
  const membership = chooseOrg(await listMemberships(db, userId), chosenOrgId);
  if (!membership) {
    return { projects: [], subscribed: false };
  }

  const entries = await projectsOf(membership.org.id, userId, db);
  const { state } = await planOf(db, membership.org.id);
  const ready = entries.some((entry) => entry.carryReadyAt) ? carryReadyFor(state) : undefined;

  return { projects: entries.map((entry) => cardOf(entry, ready)), subscribed: PAID.has(state) };
}
