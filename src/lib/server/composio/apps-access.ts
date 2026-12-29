import { json } from '@sveltejs/kit';
import { ORG_PARAM } from '$lib/server/api/bearer-page';
import { can, type OrgAction, type OrgRole } from '$lib/org-roles';
import type { TeamAccess } from '../figma/access';
import { Caller, machineCallerOf, type MachineAuth } from '../cloud-sandbox/machine-auth';
import { ownProjectOf, type ProjectHome } from '../cloud-sandbox/own-project';

const UNAUTHORIZED = 401;
const FORBIDDEN = 403;

export enum Who {
  PersonOrMachine = 'person_or_machine',
  Person = 'person'
}

export type Member = { role: OrgRole; orgName: string; userName: string };

export type AppsAccessPorts = {
  auth: MachineAuth;
  home: (sandboxId: string) => Promise<ProjectHome | null>;
  member: (orgId: string, userId: string) => Promise<Member | null>;
  person: (request: Request, url: URL, action: OrgAction | null) => Promise<TeamAccess | Response>;
};

const refused = () => json({ error: 'forbidden' }, { status: FORBIDDEN });

export async function appsAccessOf(request: Request, url: URL, action: OrgAction | null, { auth, home, member, person }: AppsAccessPorts, who = Who.PersonOrMachine): Promise<TeamAccess | Response> {
  const caller = await machineCallerOf(request, auth);
  if (caller.kind === Caller.NotMachine) {
    return person(request, url, action);
  }
  if (caller.kind === Caller.Refused) {
    return json({ error: 'invalid_token' }, { status: UNAUTHORIZED });
  }
  if (who === Who.Person) {
    return json({ error: 'disconnect_in_account' }, { status: FORBIDDEN });
  }
  const asked = url.searchParams.get(ORG_PARAM);
  if ((asked && asked !== caller.orgId) || !(await ownProjectOf(caller, home))) {
    return refused();
  }
  const found = await member(caller.orgId, caller.userId);
  if (!found || (action && !can(found.role, action))) {
    return refused();
  }

  return { orgId: caller.orgId, userId: caller.userId, ...found };
}
