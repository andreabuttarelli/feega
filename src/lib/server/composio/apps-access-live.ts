import { teamAccessOf } from '$lib/server/figma/access';
import type { OrgAction, OrgRole } from '$lib/org-roles';
import { sandboxStore } from '../cloud-sandbox/ledger-db';
import { machineAuth } from '../cloud-sandbox/machine-auth-db';
import { sandboxDb } from '../cloud-sandbox/service-db';
import { SandboxState } from '../cloud-sandbox/states';
import { appsAccessOf, type AppsAccessPorts, type Member, type Who } from './apps-access';

const RUNNING: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);
const NO_NAME = 'a teammate';

export async function runningHome(sandboxId: string) {
  const row = (await sandboxStore(sandboxDb()).live()).find((one) => one.id === sandboxId);
  if (!row || !RUNNING.has(row.state)) {
    return null;
  }
  const { data } = await sandboxDb().from('team_projects').select('org_id').eq('id', row.projectId).maybeSingle();
  const project = data as { org_id: string } | null;

  return project ? { orgId: project.org_id, projectId: row.projectId } : null;
}

async function member(orgId: string, userId: string): Promise<Member | null> {
  const db = sandboxDb();
  const [membership, org, profile] = await Promise.all([
    db.from('orgs_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle(),
    db.from('orgs').select('name').eq('id', orgId).maybeSingle(),
    db.from('profiles').select('name').eq('id', userId).maybeSingle()
  ]);
  const role = (membership.data as { role: OrgRole } | null)?.role;

  return role ? { role, orgName: (org.data as { name: string } | null)?.name ?? '', userName: (profile.data as { name: string | null } | null)?.name ?? NO_NAME } : null;
}

const ports = (): AppsAccessPorts => ({ auth: machineAuth(), home: runningHome, member, person: teamAccessOf });

export const appsAccess = (request: Request, url: URL, action: OrgAction | null, who?: Who) => appsAccessOf(request, url, action, ports(), who);
