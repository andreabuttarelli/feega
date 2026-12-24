import { env } from '$env/dynamic/private';
import { carryOnEnabled } from '../../../../packages/carry-on/src/flag';
import { allows, planOf } from '../cloud/plan';
import { supabaseCopies } from '../cloud-sandbox/copy';
import { githubWrite } from '../cloud-sandbox/github-write';
import { sandboxDeps } from '../cloud-sandbox/deps';
import { sandboxDb } from '../cloud-sandbox/service-db';
import { teamInstallationUrl } from '../github-account/team-live';
import { hubForOrg } from '../site-edit/live-hub';
import type { CarryHub, CarryServer } from './handlers';

async function hubFor(orgId: string): Promise<CarryHub | null> {
  const hub = await hubForOrg(orgId);
  if (!hub) {
    return null;
  }

  return { gh: githubWrite({ token: hub.token }), port: { installations: hub.writeInstallations, repos: hub.installationRepos } };
}

export function liveCarry(): CarryServer {
  const enabled = carryOnEnabled(env);

  return {
    enabled,
    hubFor,
    copies: enabled ? supabaseCopies(sandboxDb()) : null,
    saved: async (projectId) => (await sandboxDeps()?.saved?.get(projectId)) ?? null,
    allowed: async ({ supabase, project, role }, action) => allows(await planOf(supabase, project.orgId), action, role),
    installUrl: teamInstallationUrl
  };
}
