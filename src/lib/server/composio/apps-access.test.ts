import { describe, expect, it } from 'vitest';
import { OrgAction, OrgRoleName } from '$lib/org-roles';
import { mintCredential } from '../cloud-sandbox/machine-credential';
import { Who, appsAccessOf, type AppsAccessPorts } from './apps-access';

const SECRET = 'relay-secret';
const NOW = Date.parse('2026-12-29T11:00:00Z');
const MACHINES: Record<string, { orgId: string; projectOrgId: string; running: boolean }> = {
  s1: { orgId: 'org', projectOrgId: 'org', running: true },
  asleep: { orgId: 'org', projectOrgId: 'org', running: false },
  moved: { orgId: 'org', projectOrgId: 'other', running: true }
};
const ROLES: Record<string, OrgRoleName> = { ada: OrgRoleName.Owner, dev: OrgRoleName.Developer };

const ports: AppsAccessPorts = {
  auth: { secret: SECRET, nowMs: () => NOW, live: async (id) => MACHINES[id] ?? null },
  home: async (id) => (MACHINES[id]?.running ? { orgId: MACHINES[id].projectOrgId } : null),
  member: async (orgId, userId) => (orgId === 'org' && ROLES[userId] ? { role: ROLES[userId], orgName: 'Acme', userName: userId } : null),
  person: async () => new Response('person', { status: 418 })
};

const asked = async ({ sbx = 's1', org = 'org', sub = 'ada', query = '', action = OrgAction.ManageApps as OrgAction | null } = {}) => {
  const request = new Request(`https://oh.test/api/v1/apps${query}`, { headers: { authorization: `Bearer ${await mintCredential({ sbx, org, sub }, SECRET, NOW)}` } });
  const access = await appsAccessOf(request, new URL(request.url), action, ports);

  return access instanceof Response ? access.status : access;
};

describe('a Cloud machine asking for connected apps', () => {
  it('works for the team of its own project, as the person who opened it', async () => {
    expect(await asked()).toEqual({ orgId: 'org', orgName: 'Acme', role: OrgRoleName.Owner, userName: 'ada' });
  });

  it.each([
    ['of another team', { sbx: 's1', org: 'other' }, 401],
    ['that is not there', { sbx: 'gone' }, 401],
    ['that is not running', { sbx: 'asleep' }, 403],
    ['whose project is no longer the team’s', { sbx: 'moved' }, 403],
    ['asking for another team', { query: '?org=other' }, 403],
    ['opened by someone who left the team', { sub: 'zed' }, 403]
  ])('is refused to one %s', async (_which, change, status) => {
    expect(await asked(change)).toBe(status);
  });

  it('gets no more than the role of its person', async () => {
    const allowed = OrgRoleName.Developer;
    const access = await asked({ sub: 'dev', action: null });

    expect(access).toMatchObject({ role: allowed });
    expect(await asked({ sub: 'dev', action: OrgAction.Billing })).toBe(403);
  });

  it('cannot disconnect an app of the team', async () => {
    const request = new Request('https://oh.test/api/v1/apps?toolkit=gmail', { method: 'DELETE', headers: { authorization: `Bearer ${await mintCredential({ sbx: 's1', org: 'org', sub: 'ada' }, SECRET, NOW)}` } });

    const answer = (await appsAccessOf(request, new URL(request.url), OrgAction.ManageApps, ports, Who.Person)) as Response;

    expect([answer.status, await answer.json()]).toEqual([403, { error: 'disconnect_in_account' }]);
  });

  it('leaves a signed-in person to the usual check', async () => {
    const request = new Request('https://oh.test/api/v1/apps', { headers: { authorization: 'Bearer jwt' } });

    expect((await appsAccessOf(request, new URL(request.url), null, ports) as Response).status).toBe(418);
  });

  it('refuses a hosted project credential asking for another org or rejected by live', async () => {
    const hostedPorts: AppsAccessPorts = {
      ...ports,
      auth: {
        secret: SECRET,
        nowMs: () => NOW,
        live: async (id, projectId) => (id === 's1' && projectId === 'proj-a' ? { orgId: 'org', projectId } : null)
      }
    };
    const token = await mintCredential({ sbx: 's1', org: 'org', sub: 'ada', prj: 'proj-a' }, SECRET, NOW);
    const okReq = new Request('https://oh.test/api/v1/apps', { headers: { authorization: `Bearer ${token}` } });
    const otherOrgReq = new Request('https://oh.test/api/v1/apps?org=other', { headers: { authorization: `Bearer ${token}` } });
    const otherProjToken = await mintCredential({ sbx: 's1', org: 'org', sub: 'ada', prj: 'proj-b' }, SECRET, NOW);
    const otherProjReq = new Request('https://oh.test/api/v1/apps', { headers: { authorization: `Bearer ${otherProjToken}` } });

    expect(await appsAccessOf(okReq, new URL(okReq.url), OrgAction.ManageApps, hostedPorts)).toEqual({ orgId: 'org', orgName: 'Acme', role: OrgRoleName.Owner, userName: 'ada' });
    expect(((await appsAccessOf(otherOrgReq, new URL(otherOrgReq.url), OrgAction.ManageApps, hostedPorts)) as Response).status).toBe(403);
    expect(((await appsAccessOf(otherProjReq, new URL(otherProjReq.url), OrgAction.ManageApps, hostedPorts)) as Response).status).toBe(401);
  });
});
