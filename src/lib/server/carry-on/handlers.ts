import { json } from '@sveltejs/kit';
import { OrgAction } from '$lib/org-roles';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { parseSnapshot, Problem, type SnapshotBody } from '../../../../packages/carry-on/src/wire';
import { Http, reject } from '../cloud/access';
import { CloudAction } from '../cloud/plan';
import { openProject, type OpenedProject } from '../cloud/project-access';
import type { CopyStore } from '../cloud-sandbox/copy';
import { Visibility, WipPlace, wipPlaceOf } from '../cloud-sandbox/visibility';
import { Access, accessOf, type AccessPort } from '../cloud-sandbox/write-access';
import { saveCarryCopy } from './copy';
import { CarryRefusal, saveCarry, type CarryGithub } from './save';

export type CarryHub = { gh: CarryGithub; port: AccessPort | null };

export type CarryServer = {
  enabled: boolean;
  hubFor: (orgId: string) => Promise<CarryHub | null>;
  copies: CopyStore | null;
  allowed: (opened: OpenedProject, action: CloudAction) => Promise<boolean>;
  installUrl: (orgId: string, repo: string) => Promise<string | null>;
};

type Call = { sessionToken?: string };

const STATUS_OF: Record<CarryRefusal, Http> = {
  [CarryRefusal.NoWrite]: Http.Forbidden,
  [CarryRefusal.BaseUnknown]: Http.Conflict,
  [CarryRefusal.Protected]: Http.Conflict,
  [CarryRefusal.TooBig]: Http.BadRequest,
  [CarryRefusal.Failed]: Http.BadGateway
};

export const MESSAGE_OF: Record<CarryRefusal, string> = {
  [CarryRefusal.NoWrite]: 'Feega cannot keep your work in progress on GitHub yet. Allow the Feega app to write to this repo and it carries on by itself.',
  [CarryRefusal.BaseUnknown]: 'GitHub does not have the commit this work starts from. Push your commits and it carries on by itself.',
  [CarryRefusal.Protected]: 'A rule on this repo stops Feega from keeping your work in progress. Allow refs named feega in the rules.',
  [CarryRefusal.TooBig]: 'Your work in progress is too big to carry. Feega skips it until it is smaller.',
  [CarryRefusal.Failed]: 'The save did not go through. Nothing changed, Feega tries again.'
};

const PLAN_MESSAGE = 'Keeping the work in progress of a public repo takes a Pro plan, because Feega stores it for you. Nothing is lost, it stays on your computer.';

const PROBLEM_STATUS: Record<Problem, Http> = {
  [Problem.Shape]: Http.BadRequest,
  [Problem.Path]: Http.BadRequest,
  [Problem.TooMany]: Http.BadRequest,
  [Problem.TooBig]: Http.BadRequest
};

export const PLAN_ACTION: Record<WipPlace, CloudAction> = {
  [WipPlace.GithubRef]: CloudAction.CarryGithubRef,
  [WipPlace.PrivateCopy]: CloudAction.CarryPrivateCopy
};

type Target = { opened: OpenedProject; repo: string; ref: string; body: SnapshotBody };

async function refusal(server: CarryServer, { opened, repo }: Target, why: CarryRefusal): Promise<Response> {
  const fixUrl = why === CarryRefusal.NoWrite ? await server.installUrl(opened.project.orgId, repo).catch(() => null) : null;

  return json({ error: why, message: MESSAGE_OF[why], ...(fixUrl && { fixUrl }) }, { status: STATUS_OF[why] });
}

async function toGithub(server: CarryServer, hub: CarryHub, target: Target): Promise<Response> {
  const access = hub.port ? await accessOf(hub.port, target.repo) : Access.Unknown;
  if (access !== Access.Allowed && access !== Access.Unknown) {
    return refusal(server, target, CarryRefusal.NoWrite);
  }

  const saved = await saveCarry(hub.gh, target);

  return saved.ok ? json({ ok: true, place: WipPlace.GithubRef, ref: saved.ref, sha: saved.sha, held: saved.held }) : refusal(server, target, saved.refusal);
}

async function toCopy(server: CarryServer, target: Target): Promise<Response> {
  if (!server.copies) {
    return reject('copies_unavailable', Http.Unavailable);
  }

  const saved = await saveCarryCopy(server.copies, { orgId: target.opened.project.orgId, projectId: target.opened.project.id, ref: target.ref, body: target.body });

  return saved.ok ? json({ ok: true, place: WipPlace.PrivateCopy, ref: target.ref, held: saved.held }) : refusal(server, target, saved.refusal);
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

  let ref: string;
  try {
    ref = carryRefOf({ person: user.id, place: body.place });
  } catch {
    return reject('invalid_place', Http.BadRequest);
  }

  const hub = await server.hubFor(project.orgId);
  const place = wipPlaceOf((await hub?.gh.visibility?.(project.repo)) ?? Visibility.Unknown);
  if (!(await server.allowed(opened, PLAN_ACTION[place]))) {
    return json({ error: 'plan_required', message: PLAN_MESSAGE }, { status: Http.PaymentRequired });
  }

  const target: Target = { opened, repo: project.repo, ref, body };

  return place === WipPlace.GithubRef && hub ? toGithub(server, hub, target) : toCopy(server, target);
}
