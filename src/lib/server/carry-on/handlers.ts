import { json } from '@sveltejs/kit';
import { OrgAction } from '$lib/org-roles';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { parseSnapshot, Problem } from '../../../../packages/carry-on/src/wire';
import { Http, reject } from '../cloud/access';
import { openProject } from '../cloud/project-access';
import { Access, accessOf, type AccessPort } from '../cloud-sandbox/write-access';
import { CarryRefusal, saveCarry, type CarryGithub } from './save';

export type CarryHub = { gh: CarryGithub; port: AccessPort | null };

export type CarryServer = {
  enabled: boolean;
  hubFor: (orgId: string) => Promise<CarryHub | null>;
  installUrl: (orgId: string, repo: string) => Promise<string | null>;
};

type Call = { sessionToken?: string };

const STATUS_OF: Record<CarryRefusal, Http> = {
  [CarryRefusal.NoWrite]: Http.Forbidden,
  [CarryRefusal.PublicRepo]: Http.Conflict,
  [CarryRefusal.BaseUnknown]: Http.Conflict,
  [CarryRefusal.Protected]: Http.Conflict,
  [CarryRefusal.Failed]: Http.BadGateway
};

export const MESSAGE_OF: Record<CarryRefusal, string> = {
  [CarryRefusal.NoWrite]: 'Feega cannot keep your work in progress on GitHub yet. Allow the Feega app to write to this repo and it carries on by itself.',
  [CarryRefusal.PublicRepo]: 'This repository is public, so Feega keeps your work in progress off GitHub.',
  [CarryRefusal.BaseUnknown]: 'GitHub does not have the commit this work starts from. Push your commits and it carries on by itself.',
  [CarryRefusal.Protected]: 'A rule on this repo stops Feega from keeping your work in progress. Allow refs named feega in the rules.',
  [CarryRefusal.Failed]: 'GitHub did not accept the save. Nothing changed there, Feega tries again.'
};

const PROBLEM_STATUS: Record<Problem, Http> = {
  [Problem.Shape]: Http.BadRequest,
  [Problem.Path]: Http.BadRequest,
  [Problem.TooMany]: Http.BadRequest,
  [Problem.TooBig]: Http.BadRequest
};

async function refusal(server: CarryServer, orgId: string, repo: string, why: CarryRefusal): Promise<Response> {
  const fixUrl = why === CarryRefusal.NoWrite ? await server.installUrl(orgId, repo).catch(() => null) : null;

  return json({ error: why, message: MESSAGE_OF[why], ...(fixUrl && { fixUrl }) }, { status: STATUS_OF[why] });
}

export async function snapshotHandler(call: Call, raw: Record<string, unknown>, server: CarryServer): Promise<Response> {
  if (!server.enabled) {
    return reject('not_found', Http.NotFound);
  }

  const body = parseSnapshot(raw);
  if (typeof body === 'string') {
    return reject(body, PROBLEM_STATUS[body]);
  }

  const opened = await openProject(call.sessionToken ?? '', body.project, OrgAction.Edit);
  if (opened instanceof Response) {
    return opened;
  }

  const { project, user } = opened;
  if (!project.repo) {
    return reject('no_repo', Http.Conflict);
  }

  const hub = await server.hubFor(project.orgId);
  if (!hub) {
    return reject('github_not_connected', Http.Conflict);
  }

  let ref: string;
  try {
    ref = carryRefOf({ person: user.id, place: body.place });
  } catch {
    return reject('invalid_place', Http.BadRequest);
  }

  const access = hub.port ? await accessOf(hub.port, project.repo) : Access.Unknown;
  if (access !== Access.Allowed && access !== Access.Unknown) {
    return refusal(server, project.orgId, project.repo, CarryRefusal.NoWrite);
  }

  const saved = await saveCarry(hub.gh, { repo: project.repo, ref, body });
  if (!saved.ok) {
    return refusal(server, project.orgId, project.repo, saved.refusal);
  }

  return json({ ok: true, ref: saved.ref, sha: saved.sha, held: saved.held });
}
