import { createHash, randomUUID } from 'node:crypto';
import { json, text } from '@sveltejs/kit';
import { GithubRefusal, refusalMessage } from '$lib/server/cloud-sandbox/save-out';
import { AccessError, GitHubStatus, Readability, github, installUrlOf } from './github';
import type { GitHubApp } from './config';
import type { PreviewStore } from './previews';
import { bootFailure } from './boot-failure';
import { channelOf, codeOf, previewTokenOf, roomIdOf, roomOfCode } from './signed';

export enum SignIn {
  Unavailable = 'unavailable',
  SignedOut = 'signed-out',
  SignedIn = 'signed-in'
}

enum Verdict {
  Allowed = 'allowed',
  SignIn = 'sign-in',
  NoAccess = 'no-access',
  NotVisible = 'not-visible',
  Unavailable = 'unavailable'
}

enum Http {
  BadRequest = 400,
  Unauthorized = 401,
  Forbidden = 403,
  NotFound = 404,
  Conflict = 409,
  BadGateway = 502,
  Unavailable = 503
}

enum RoomRole {
  Editor = 'editor',
  Computer = 'computer'
}

export type Hub = ReturnType<typeof github>;

export type Realtime = { url: string; key: string };

export type RoomSeat = { room: string; userId: string; until: number };

export type RoomGate = { admit: (seat: RoomSeat) => Promise<void> };

export type ComputerSeat = {
  secret: string;
  realtime: Realtime;
  gate: RoomGate;
  mint: ((userId: string, until: number) => Promise<string>) | null;
};

export type CloudCall = {
  userId: string;
  secret: string;
  app: GitHubApp | null;
  login: string;
  avatar: string;
  who?: () => Promise<{ name: string; avatar: string | null }>;
  hub: Hub | null;
  realtime: Realtime;
  sessionToken: string;
  gate: RoomGate;
  store: PreviewStore;
  clientPreview: () => Promise<boolean>;
  send: typeof fetch;
  log: (entry: Record<string, unknown>) => void;
};

const REPO = /^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/;
const DEFAULT_REF = 'HEAD';
const VERDICT_TTL_MS = 5 * 60 * 1000;
const PR_TITLE = 'Edit with Feega';
const PR_ID_LENGTH = 8;
const COMPUTER = 'computer';
const MAX_NAME = 60;
const NO_SIGN_IN = 'sign in with GitHub first';
const BAD_REPO = 'repo must look like owner/name';
const NEEDS_CLOUD = 'Client links need Feega Cloud. Subscribe in Team settings.';
const TARBALL_TYPE = 'application/gzip';
const COMMIT_HEADER = 'x-feega-commit';
const PREVIEW_PATH = '/p/';
const ROOM_SEAT_MS = 8 * 60 * 60 * 1000;
const NO_MINT = 'computers cannot join rooms here, set SUPABASE_JWT_SECRET';

const REFUSALS: Record<Exclude<Verdict, Verdict.Allowed>, { status: Http; message: string }> = {
  [Verdict.SignIn]: { status: Http.Unauthorized, message: 'connect GitHub to join this session' },
  [Verdict.NoAccess]: { status: Http.Forbidden, message: 'your GitHub account cannot read this repo' },
  [Verdict.NotVisible]: { status: Http.Unauthorized, message: 'Connect GitHub to open this repo' },
  [Verdict.Unavailable]: { status: Http.Unavailable, message: 'GitHub is not responding, retry' }
};

const VERDICT_OF: Record<Readability, Verdict> = {
  [Readability.Readable]: Verdict.Allowed,
  [Readability.Unreadable]: Verdict.NoAccess,
  [Readability.Unavailable]: Verdict.Unavailable
};

const verdicts = new Map<string, { verdict: Verdict; until: number }>();

async function verdictOf(call: CloudCall, repo: string, now = Date.now()): Promise<Verdict> {
  if (!call.hub) {
    return Verdict.SignIn;
  }

  const key = `${call.userId} ${repo}`;
  const held = verdicts.get(key);
  if (held && now < held.until) {
    return held.verdict;
  }

  const verdict = VERDICT_OF[await call.hub.canRead(repo)];
  if (verdict === Verdict.Unavailable) {
    return verdict;
  }

  verdicts.set(key, { verdict, until: now + VERDICT_TTL_MS });
  return verdict;
}

const refused = (verdict: Exclude<Verdict, Verdict.Allowed>) => text(REFUSALS[verdict].message, { status: REFUSALS[verdict].status });

const repoParam = (url: URL) => {
  const repo = url.searchParams.get('repo') ?? '';
  return REPO.test(repo) ? repo : null;
};

const refOf = (url: URL) => url.searchParams.get('ref') || DEFAULT_REF;

const installUrlFor = (call: CloudCall) => (call.app ? installUrlOf(call.app.slug) : '');

export function failed(error: unknown): Response {
  if (error instanceof AccessError) {
    return json({ error: error.message, installUrl: error.installUrl }, { status: Http.Forbidden });
  }

  return text(error instanceof Error ? error.message : String(error), { status: Http.BadGateway });
}

async function me(call: CloudCall): Promise<Response> {
  const clientPreview = await call.clientPreview();
  if (!call.app) {
    return json({ signIn: SignIn.Unavailable, clientPreview });
  }
  if (!call.hub) {
    return json({ signIn: SignIn.SignedOut, clientPreview });
  }

  return json({ signIn: SignIn.SignedIn, login: call.login, avatar: call.avatar, installUrl: installUrlFor(call), clientPreview });
}

async function access(call: CloudCall): Promise<Response> {
  if (!call.hub) {
    return text(NO_SIGN_IN, { status: Http.Unauthorized });
  }

  const repos = await call.hub.repos();
  return json({ repos, needsInstall: repos.length === 0, installUrl: installUrlFor(call) });
}

async function branches(call: CloudCall, url: URL): Promise<Response> {
  const repo = repoParam(url);
  if (!call.hub) {
    return text(NO_SIGN_IN, { status: Http.Unauthorized });
  }
  if (!repo) {
    return text(BAD_REPO, { status: Http.BadRequest });
  }

  return json(await call.hub.branches(repo));
}

async function publicTarball(call: CloudCall, repo: string, ref: string): Promise<ReadableStream<Uint8Array> | null> {
  const response = await call.send(`https://codeload.github.com/${repo}/tar.gz/${ref}`);
  if (!response.ok) {
    throw new GitHubStatus(response.status, `GitHub answered ${response.status} for ${repo}@${ref}`);
  }

  return response.body;
}

async function repo(call: CloudCall, url: URL): Promise<Response> {
  const name = repoParam(url);
  if (!name) {
    return text(BAD_REPO, { status: Http.BadRequest });
  }

  const ref = refOf(url);
  try {
    const [body, commit] = call.hub ? await Promise.all([call.hub.tarball(name, ref), call.hub.headOf(name, ref)]) : [await publicTarball(call, name, ref), ''];
    return new Response(body, { headers: { 'content-type': TARBALL_TYPE, [COMMIT_HEADER]: commit } });
  } catch (error) {
    if (error instanceof GitHubStatus && error.status === Http.NotFound) {
      return refused(Verdict.NotVisible);
    }

    throw error;
  }
}

async function pull(call: CloudCall, _url: URL, body: Record<string, unknown>): Promise<Response> {
  if (!call.hub) {
    return text(NO_SIGN_IN, { status: Http.Unauthorized });
  }

  const { repo: name, ref, commit, files, patch } = body as { repo: string; ref: string; commit: string | null; files: Record<string, string | null>; patch: string };
  if (!REPO.test(name ?? '')) {
    return text(BAD_REPO, { status: Http.BadRequest });
  }

  const id = createHash('sha256').update(JSON.stringify([name, ref, commit, files])).digest('hex').slice(0, PR_ID_LENGTH);
  const description = `Edited with Feega Cloud.\n\n\`\`\`diff\n${patch}\n\`\`\``;
  try {
    return json({ url: await call.hub.pullRequest({ repo: name, ref, commit, id, files, title: PR_TITLE, body: description }) });
  } catch (error) {
    if (error instanceof GitHubStatus && error.refusal === GithubRefusal.Moved) {
      return text(refusalMessage(error.refusal), { status: Http.Conflict });
    }

    throw error;
  }
}

async function readable(call: CloudCall, url: URL, then: (repo: string, ref: string) => Response | Promise<Response>): Promise<Response> {
  const name = repoParam(url);
  if (!name) {
    return text(BAD_REPO, { status: Http.BadRequest });
  }

  const verdict = await verdictOf(call, name);
  return verdict === Verdict.Allowed ? then(name, refOf(url)) : refused(verdict);
}

const connect = (call: CloudCall, url: URL) => readable(call, url, (repo, ref) => json({ code: codeOf({ repo, ref }, call.secret) }));

const room = (call: CloudCall, url: URL) =>
  readable(call, url, async (repo, ref) => {
    const channel = channelOf(repo, ref, call.secret);
    await call.gate.admit({ room: channel, userId: call.userId, until: Date.now() + ROOM_SEAT_MS });

    const person = await call.who?.();

    return json({ id: roomIdOf(repo, ref), channel, name: person?.name || call.login, ...(person?.avatar && { avatar: person.avatar }), role: RoomRole.Editor, realtime: call.realtime, token: call.sessionToken });
  });

async function computerRoom({ secret, realtime, gate, mint }: ComputerSeat, url: URL): Promise<Response> {
  const seat = roomOfCode(url.searchParams.get('code') ?? '', secret);
  if (!seat) {
    return text('this code is not a Feega Cloud session code', { status: Http.Forbidden });
  }
  if (!mint) {
    return text(NO_MINT, { status: Http.Unavailable });
  }

  const channel = channelOf(seat.repo, seat.ref, secret);
  const userId = randomUUID();
  const until = Date.now() + ROOM_SEAT_MS;
  await gate.admit({ room: channel, userId, until });

  const name = (url.searchParams.get('name') || COMPUTER).slice(0, MAX_NAME);
  return json({ ...seat, id: roomIdOf(seat.repo, seat.ref), channel, name, role: RoomRole.Computer, realtime, token: await mint(userId, until) });
}

async function canPublish(call: CloudCall, repo: string): Promise<boolean> {
  return !call.app || (await verdictOf(call, repo)) === Verdict.Allowed;
}

async function publishPreview(call: CloudCall, _url: URL, body: Record<string, unknown>): Promise<Response> {
  if (!(await call.clientPreview())) {
    return text(NEEDS_CLOUD, { status: Http.Forbidden });
  }
  const { repo: name = '', days, sizes = {} } = body as { repo?: string; days: number; sizes?: Record<string, number> };
  if (!REPO.test(name)) {
    return text(BAD_REPO, { status: Http.BadRequest });
  }
  if (!(await canPublish(call, name))) {
    return text(`no access to ${name}`, { status: Http.Forbidden });
  }

  return asked(() => call.store.begin({ owner: call.userId, repo: name, days, sizes }));
}

async function finishPreview(call: CloudCall, url: URL, body: Record<string, unknown>): Promise<Response> {
  if (!(await call.clientPreview())) {
    return text(NEEDS_CLOUD, { status: Http.Forbidden });
  }

  return asked(async () => {
    const { id, expiresAt } = await call.store.finish(String(body.id ?? ''), call.userId);
    return { id, expiresAt, url: `${url.origin}${PREVIEW_PATH}${id}?t=${previewTokenOf(id, expiresAt, call.secret)}` };
  });
}

async function asked(answer: () => Promise<unknown>): Promise<Response> {
  try {
    return json(await answer());
  } catch (error) {
    return text(error instanceof Error ? error.message : String(error), { status: Http.BadRequest });
  }
}

async function revokePreview(call: CloudCall, url: URL): Promise<Response> {
  const done = await call.store.revoke(url.searchParams.get('id') ?? '', call.userId);

  return done ? json({ revoked: true }) : text('not found', { status: Http.NotFound });
}

export const cloudApi = { me, access, branches, repo, pull, connect, room, computerRoom, publishPreview, finishPreview, revokePreview, bootFailure };
