import { createHash } from 'node:crypto';
import { MINUTE_MS, MachineProvider, MachineSize, machineProviderOf, millicreditsPerMinute } from '$lib/machine-rates';
import { EnvProblem, EnvProblemKind } from '../cloud-env/problem';
import { hide } from '../cloud-env/redact';
import type { AppStatus } from './bootstrap';
import { ASSIGN_BODY_ENV, CREDENTIAL_BODY_ENV, appFileProbe, appFileSays, CopyKind, credentialWriteLines, ENV_PRINT_ENV, HOST_TARBALL, REJOIN_BODY_ENV, ReopenHost, Stage, appHintOf, lastRunWipe, openingProbe, deltaFetchLine, fetchLine, appOf, appProbe, bootstrapScript, changesProbe, busyProbe, failureOf, holdsWorkProbe, hostEnv, hostFetchScript, hostRestart, REBUILD_MARK, clearRebuildMark, rebuildMarkProbe, hostScript, parseFailure, parseReopenQuick, rejoinScript, reopenQuickScript, stageOf, stageProbe, storeFailure, wakeProbe } from './bootstrap';
import { Denial, Takeover, gateOf, swapOf, type Account, type Allowance, type Facts, type LiveSandbox, type Rival } from './abuse';
import { CapHit, headroomOf } from './caps';
import { recapOf, type Recap } from './limit-recap';
import { credentialBodyOf } from './credential-delivery';
import { laps, type Laps } from './laps';
import { Standing } from '../spend/global-cap';
import type { SpendGate } from '../spend/global-gate';
import { AlertKind } from '../spend/owner-alert';
import { Availability, availabilityOf, capsOf, type Env } from './config';
import { bookSession } from './cost';
import { LeaseMove, leaseOf, warningIn } from './lease';
import { CREDITS_GRACE_MS, DAY_WINDOW_MS, MAX_SESSION_MS, MAX_STARTS, MONTH_WINDOW_MS, SANDBOX_TIMEOUT_MS, START_WINDOW_MS, BOOT_STALL_MS, STOP_ATTEMPTS, STUCK_MS } from './limits';
import { ReconcileAction } from './reconcile';
import { NotReady, type SandboxRow, type SandboxStore } from './ledger-db';
import { emptySaved, memorySaved, type SavedStore, type SavedWork, type Saving } from './autosave';
import { sentenceOf, type Clash } from './clash';
import { factsOf as openingFactsOf, openingOf as buildOpening, timingOf, usualOf, type Facts as OpeningFacts, type Opening, type Usual } from './opening-steps';
import { UPDATE_DELTA_FILE, UPDATE_NEW_ARCHIVE, UPDATE_OLD_ARCHIVE, UPDATE_OLD_SHAS, behindClash, deltaScript, reinstallScript, reportOf, treeUpdateScript, updateScript, type UpdateReport } from './update-in-place';
import { shasOfEntries } from './delta';
import { versionOfTarball } from './host-package';
import { bringWebEdits } from './web-edits';
import { settleWatcher } from './settle-watcher';
import { gunzipSync } from 'node:zlib';
import { carryCopyPrefix } from '../../../../packages/carry-on/src/copy-path';
import { carryOnEnabled } from '../../../../packages/carry-on/src/flag';
import { startPointOf } from './start-point';
import type { Alert } from './backstop';
import { NO_WRITE, NO_WRITE_ASKED, type SavedSummary } from '$lib/cloud/saved-summary';
import type { Cleaning } from './clean-saved';
import { change } from './saved-claim';
import { baseOfCopy, storedCopyOf, copyIsNewest, kindOfCopy, type CopyStore, type Delta } from './copy';
import type { BaseEntry } from './collect';
import type { GithubSave } from './github-write';
import { networkPolicyOf, type Brokering } from './policy';
import { KEEPS_DISK, NoRoom, NotRunning, ProviderKind, RunState, type ProviderSession, type SandboxProvider } from './provider';
import { DUE, Due } from './due';
import { Holder, holderOf } from './saved-proof';
import { carriedAll, carriedProbe, type Private } from './machine-private';
import { Disk, diskOf, markDisk, provenBefore, runningAgain, takeDisks, noteClean, type Taken } from './disk-take';
import type { MachineDeps } from './autosave-all';
import { SandboxState, isLive, statesFrom } from './states';
import { machineFor } from './spare';
import type { Spares } from './spares-db';
import { WipPlace } from './visibility';
import { EMPTY_TREE, isOwnRepo } from './own-files';
import type { MachineProjects } from './machine-projects';
import { isLegacy, LEGACY_PLACE, pathsOf, type Place } from './places';
import { ACTIVE_STATES as HOSTED_ACTIVE, canHost, clearHosted, oneMachineOn, openHosted, type HostedDeps } from './hosted-project';
import { NeighbourScope, neighboursOf, type RepoReader } from './neighbours';
import type { Held } from '../../../../packages/carry-on/src/secrets';

export type SharedSession = { sid: string; url: string; expiresAtMs: number; ended: boolean; own?: boolean };

export type InSpace = { spaceId?: string };

export type SharePort = {
  hosting: (projectId: string, nowMs: number, except: string | null) => Promise<string | null>;
  session: (sid: string) => Promise<SharedSession | null>;
  visitors: (sid: string, exceptUserId: string) => Promise<number>;
  start: (request: { orgId: string; hostId: string; projectName: string; projectId: string; spaceId?: string }, nowMs: number) => Promise<SharedSession>;
  touch: (sid: string, nowMs: number) => Promise<void>;
  close: (sid: string, nowMs: number) => Promise<void>;
  closed?: (sid: string) => Promise<boolean>;
  hostUp?: (sid: string) => Promise<boolean>;
  neverHosted?: (nowMs: number) => Promise<string[]>;
  hostToken: (input: { sid: string; orgId: string; hostId: string; expMs: number }) => Promise<string>;
};

export type Deps = {
  provider: SandboxProvider;
  kind?: ProviderKind;
  store: SandboxStore;
  spares?: Spares;
  shares: SharePort;
  env: Env;
  webOrigin?: string;
  projectEnv: (projectId: string) => Promise<Record<string, string>>;
  nowMs: () => number;
  later?: (work: () => Promise<void>) => Promise<void>;
  host: { spec: string; bytes?: Uint8Array };
  region: string;
  baseSnapshotId?: string | null;
  saveOut?: (row: SandboxRow) => Promise<boolean>;
  proTry?: (orgId: string) => Promise<unknown>;
  saved?: SavedStore;
  copies?: CopyStore;
  cleaning?: Cleaning;
  installUrl?: (orgId: string, repo: string) => Promise<string | null>;
  alert?: (row: SandboxRow, kind: Alert, deleteOnMs?: number) => Promise<void>;
  github?: (orgId: string) => Promise<GithubSave | null>;
  spend?: SpendGate;
  credential?: (row: SandboxRow, projectId?: string) => Promise<{ token: string; expiresAtMs: number }>;
  ownerAlert?: (kind: AlertKind, text: string) => Promise<void>;
  archive?: { url: string; deltaUrl?: string; issue: (ask: { orgId: string; repo: string; sha: string }) => Promise<string> };
  machineProjects?: MachineProjects;
  repoOf?: RepoReader;
  alone?: (orgId: string) => Promise<boolean>;
  personalSpace?: (orgId: string, userId: string) => Promise<string>;
  personalIds?: (projectIds: string[]) => Promise<ReadonlySet<string>>;
  savePlace?: (row: SandboxRow, projectId: string, place: Place) => Promise<boolean>;
};

export type Starting = OpenInput & { resumeSha?: string | null; restore?: { link: string; kind: CopyKind; oldSha: string | null } | null };

export type OpenInput = { userId: string; orgId: string; project: { id: string; name: string; repo: string }; sha: string | null; githubToken: string | null; account: Account; allowance: Allowance; appDir?: string | null; personalOf?: string | null };

export enum Outcome {
  Refused = 'refused',
  Joined = 'joined',
  Started = 'started',
  Running = 'running',
  Busy = 'busy'
}

export enum Refusal {
  NotAllowed = 'not_allowed',
  Killed = 'killed',
  Unconfigured = 'unconfigured',
  NotReady = 'not_ready',
  CapDaily = 'cap_daily',
  CapMonthly = 'cap_monthly',
  CloudFull = 'cloud_full',
  NoMachines = 'no_machines',
  NoCommit = 'no_commit',
  UnsavedChanges = 'unsaved_changes',
  TooManyStarts = 'too_many_starts',
  EnvUnreadable = 'env_unreadable'
}

const ENV_REFUSAL: Record<EnvProblemKind, Refusal> = {
  [EnvProblemKind.Unreadable]: Refusal.EnvUnreadable
};

const APP_ENV_NAMES = 'FEEGA_APP_ENV_NAMES';

export type Opened = { outcome: Outcome.Refused; why: Refusal | Denial; retryAtMs?: number | null; rival?: string; recap?: Recap } | { outcome: Exclude<Outcome, Outcome.Refused>; sid: string | null; state: SandboxState | null; paused?: string };

export enum Readiness {
  Live = 'live',
  NoApp = 'ready-no-app'
}

export type Status = { capStopsAtMs: number | null; stoppedByCap: boolean; saved: SavedSummary | null; state: SandboxState | null; sid: string | null; deadlineMs: number | null; warnInMs: number | null; failedStage: string | null; failedReason: string | null; app: AppStatus | null; readiness: Readiness | null; creditsOutUntilMs: number | null; opening: Opening | null };

const TAG_APP = 'feega-sandbox';
const NAME_PREFIX = 'fs-';
const NAME_HEX = 24;
const FAILED_STAGE_CREATE = 'create';
const FAILED_STAGE_WAKE = 'wake';
const FAILED_STAGE_TIMEOUT = 'timeout';
const FAILED_STAGE_STALLED = 'stalled';
const STALLED_REASON = 'The machine stopped making progress. Try again.';
const ERROR_CHARS = 300;
const STAGE_STOP_FAILED = 'stop_failed';
const QUIET: ReadonlySet<RunState> = new Set([RunState.Stopped, RunState.Stopping, RunState.Missing, RunState.Failed]);

const REFUSAL_OF: Record<Availability, Refusal | null> = {
  [Availability.Open]: null,
  [Availability.NotAllowed]: Refusal.NotAllowed,
  [Availability.Killed]: Refusal.Killed,
  [Availability.Unconfigured]: Refusal.Unconfigured
};

const CAP_REFUSAL: Record<CapHit, Refusal> = { [CapHit.Daily]: Refusal.CapDaily, [CapHit.Monthly]: Refusal.CapMonthly };

const BUILDING_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting]);

const READY_STAGES: ReadonlySet<Stage | null> = new Set([Stage.Ready, Stage.ReadyNoApp]);

const PROBE_OF: Partial<Record<SandboxState, string>> = {
  [SandboxState.Creating]: stageProbe(),
  [SandboxState.Installing]: stageProbe(),
  [SandboxState.Starting]: wakeProbe()
};

export const nameOf = (orgId: string, projectId: string): string => `${NAME_PREFIX}${createHash('sha256').update(`${orgId}:${projectId}`).digest('hex').slice(0, NAME_HEX)}`;

const NAME_SUFFIXES = ['', '-b', '-c', '-d'];

export const namesOf = (orgId: string, projectId: string): string[] => NAME_SUFFIXES.map((suffix) => `${nameOf(orgId, projectId)}${suffix}`);

async function allProven(deps: Deps, row: SandboxRow, name: string): Promise<boolean> {
  const saved = (await deps.saved?.get(row.projectId)) ?? null;
  if (!provenBefore(row, saved, name)) {
    return false;
  }

  for (const one of await neighboursOf(deps, row, NeighbourScope.All)) {
    if (!provenBefore(row, (await deps.saved?.get(one.projectId)) ?? null, name)) {
      return false;
    }
  }

  return true;
}

async function successorOf(deps: Deps, row: SandboxRow): Promise<string | null> {
  for (const name of namesOf(row.orgId, row.projectId).filter((one) => one !== row.providerName)) {
    if ((await allProven(deps, row, name)) || (await deps.provider.view(name)).state === RunState.Missing) {
      return name;
    }
  }

  return null;
}

const machinesOf = (deps: Deps): MachineDeps => ({ provider: deps.provider, saved: deps.saved, copies: deps.copies, nowMs: deps.nowMs, github: deps.github ?? (async () => null) });

type Started = Exclude<Opened, { outcome: Outcome.Refused }>;

export const refused = (why: Refusal | Denial, retryAtMs?: number | null, rival?: string, recap?: Recap): Opened => ({ outcome: Outcome.Refused, why, ...(retryAtMs !== undefined && { retryAtMs }), ...(rival && { rival }), ...(recap && { recap }) });

const opened = (outcome: Exclude<Outcome, Outcome.Refused>, row: SandboxRow | null, sid: string | null = row?.shareSessionId ?? null): Started => ({ outcome, sid, state: row?.state ?? null });

export async function cloudFull(deps: Deps): Promise<boolean> {
  return deps.spend ? (await deps.spend.read()).standing === Standing.Full : false;
}

export async function headroom(deps: Deps, orgId: string): Promise<CapHit | null> {
  const nowMs = deps.nowMs();
  const [sessions, snapshotBytes] = await Promise.all([
    deps.store.sessionsSince(orgId, nowMs - MONTH_WINDOW_MS),
    deps.store.snapshotBytesOf(orgId)
  ]);
  const { hit } = headroomOf({ caps: capsOf(deps.env), sessions, snapshotBytes, nowMs });

  return hit;
}

export async function personalIdsOf(deps: Deps, live: SandboxRow[]): Promise<ReadonlySet<string>> {
  if (!deps.personalIds || live.length === 0) {
    return new Set();
  }

  try {
    return await deps.personalIds([...new Set(live.map((row) => row.projectId))]);
  } catch {
    return new Set();
  }
}

async function hostedLiveOf(deps: Deps, input: OpenInput, live: SandboxRow[], personalIds: ReadonlySet<string>): Promise<LiveSandbox[]> {
  if (input.personalOf || !deps.machineProjects) {
    return [];
  }

  const own = live.filter((row) => row.createdBy === input.userId && row.orgId === input.orgId && personalIds.has(row.projectId));
  if (own.length === 0) {
    return [];
  }

  const lists = await Promise.all(own.map((machine) => deps.machineProjects!.list(machine.id)));

  return lists
    .flat()
    .filter((proj) => HOSTED_ACTIVE.has(proj.state) && proj.projectId !== input.project.id)
    .map((proj) => ({ createdBy: input.userId, orgId: input.orgId, projectId: proj.projectId }));
}

async function rivalsOf(deps: Deps, input: OpenInput, live: SandboxRow[]): Promise<Rival[]> {
  const own = live.filter((row) => row.createdBy === input.userId);

  return Promise.all(own.map(async (row) => ({ id: row.id, projectId: row.projectId, startedAtMs: row.startedAtMs ?? row.createdAtMs, visitors: row.shareSessionId ? await deps.shares.visitors(row.shareSessionId, input.userId) : 0 })));
}

export async function sharedFor(deps: Deps, input: Pick<OpenInput, 'userId' | 'orgId' | 'project'> & InSpace): Promise<SharedSession> {
  return deps.shares.start({ orgId: input.orgId, hostId: input.userId, projectName: input.project.name, projectId: input.project.id, ...(input.spaceId && { spaceId: input.spaceId }) }, deps.nowMs());
}

type Hosted = Pick<OpenInput, 'userId' | 'orgId'> & { projectId: string } & InSpace;

const hostedOf = ({ userId, orgId, project, spaceId }: Pick<OpenInput, 'userId' | 'orgId' | 'project'> & InSpace): Hosted => ({ userId, orgId, projectId: project.id, spaceId });

const FREE_SPACE_ENV = 'FEEGA_FREE_SPACE';

type EnvInputs = { vars: Record<string, string> };

export async function envInputsOf(deps: Deps, input: Hosted): Promise<EnvInputs> {
  const vars = await deps.projectEnv(input.projectId);

  return { vars };
}

export async function buildEnv(deps: Deps, share: SharedSession, input: Hosted, inputs: EnvInputs): Promise<Record<string, string>> {
  const expMs = Math.min(share.expiresAtMs, deps.nowMs() + MAX_SESSION_MS);
  const hostToken = await deps.shares.hostToken({ sid: share.sid, orgId: input.orgId, hostId: input.userId, expMs });
  const names = Object.keys(inputs.vars);

  return { ...inputs.vars, ...(names.length && { [APP_ENV_NAMES]: names.join(',') }), [ENV_PRINT_ENV]: envPrintOf(inputs.vars), ...(share.own && !input.spaceId && { [FREE_SPACE_ENV]: '1' }), ...hostEnv({ sid: share.sid, hostToken, url: share.url, expiresAt: new Date(expMs).toISOString(), project: input.projectId }) };
}

export async function envOf(deps: Deps, share: SharedSession, input: Hosted): Promise<Record<string, string>> {
  return buildEnv(deps, share, input, await envInputsOf(deps, input));
}

const envPrintOf = (vars: Record<string, string>): string => createHash('sha256').update(JSON.stringify(Object.entries(vars).sort(([a], [b]) => (a < b ? -1 : 1)))).digest('hex');

async function startHost(deps: Deps, name: string, share: SharedSession, input: OpenInput): Promise<void> {
  await deps.provider.run(name, { cmd: 'bash', args: ['-c', hostScript(input.appDir ?? null, appHintOf(input.project.name))], env: await envOf(deps, share, hostedOf(input)), detached: true });
}

async function fetchHost(deps: Deps, name: string): Promise<boolean> {
  const version = versionOfTarball(deps.host.spec);
  if (!version) {
    return false;
  }

  try {
    const { exitCode } = await deps.provider.run(name, { cmd: 'bash', args: ['-c', hostFetchScript(deps.host.spec, version)] });

    return exitCode === 0;
  } catch {
    return false;
  }
}

export const msSince = (startMs: number): number => Math.max(0, Math.round(performance.now() - startMs));

export async function closeShare(deps: Deps, share: SharedSession | null): Promise<void> {
  if (!share) {
    return;
  }

  await deps.shares.close(share.sid, deps.nowMs()).catch(() => undefined);
}

async function dropShare(deps: Deps, claimed: SandboxRow, share: SharedSession | null): Promise<void> {
  if (share) {
    await deps.store.patch(claimed.id, [SandboxState.Creating], { shareSessionId: null });
  }

  await closeShare(deps, share);
}

async function startMachine(deps: Deps, name: string): Promise<boolean> {
  try {
    await deps.provider.start(name);

    return await runningAgain(deps.provider, name);
  } catch {
    return false;
  }
}

const sizeFor = (deps: Deps, { allowance }: Pick<OpenInput, 'allowance'>): MachineSize =>
  deps.kind === ProviderKind.Agent37 ? (allowance.size ?? MachineSize.TwoCpuFourGb) : MachineSize.TwoCpuFourGb;

async function fitPlan(deps: Deps, row: SandboxRow, size: MachineSize): Promise<MachineSize> {
  if (row.size === size || row.provider !== ProviderKind.Agent37 || !deps.provider.resize) {
    return row.size;
  }

  try {
    await deps.provider.resize(row.providerName, size);

    return size;
  } catch (error) {
    console.error(JSON.stringify({ event: 'sandbox_resize_failed', sandboxId: row.id, from: row.size, to: size, message: error instanceof Error ? error.message : String(error) }));

    return row.size;
  }
}

type StartedAt = { running: boolean; size: MachineSize };

async function startFitted(deps: Deps, row: SandboxRow, input: OpenInput): Promise<StartedAt> {
  if (!(await startMachine(deps, row.providerName))) {
    return { running: false, size: row.size };
  }

  const wanted = sizeFor(deps, input);
  const size = await fitPlan(deps, row, wanted);

  return { running: wanted === row.size || (await runningAgain(deps.provider, row.providerName)), size };
}

async function resolveHost(deps: Deps, name: string, host: ReopenHost): Promise<{ ok: boolean; fetchHostMs: number }> {
  if (host !== ReopenHost.Missing) {
    return { ok: true, fetchHostMs: 0 };
  }

  const started = performance.now();
  const ok = await fetchHost(deps, name);

  return { ok, fetchHostMs: msSince(started) };
}

const fetchShaOf = ({ resumeSha, sha }: Pick<BootInput, 'resumeSha' | 'sha'>): string | null => resumeSha ?? sha;

const brokeringOf = (deps: Deps, input: Starting): Brokering | null => (!isOwnRepo(input.project.repo) && !deps.archive && input.githubToken && fetchShaOf(input) ? { token: input.githubToken, repo: input.project.repo, sha: fetchShaOf(input) as string, alsoSha: input.restore?.oldSha ?? null } : null);

export const archiveOf = async (deps: Deps, input: Pick<OpenInput, 'orgId' | 'project'>, sha: string) => (!isOwnRepo(input.project.repo) && deps.archive ? { url: deps.archive.url, ticket: await deps.archive.issue({ orgId: input.orgId, repo: input.project.repo, sha }) } : null);

type BootInput = Pick<Starting, 'userId' | 'orgId' | 'project' | 'sha' | 'resumeSha' | 'appDir' | 'restore'> & InSpace;

enum OpenPath {
  Create = 'create',
  Adopt = 'adopt',
  Wake = 'wake'
}

type ArchiveLink = { url: string; ticket: string };

type PreparedArchives = { archive: ArchiveLink | null; oldArchive: ArchiveLink | null };

export type BootPrepared = { env?: Record<string, string>; archives?: PreparedArchives; credentialBody?: string | null };

const issueCredential = (deps: Deps, row: SandboxRow) => (deps.credential ? deps.credential(row) : Promise.resolve(null));

async function archivesOf(deps: Deps, input: Pick<OpenInput, 'orgId' | 'project'> & Pick<BootInput, 'sha' | 'resumeSha' | 'restore'>): Promise<PreparedArchives> {
  const [archive, oldArchive] = await Promise.all([
    archiveOf(deps, input, fetchShaOf(input) as string),
    input.restore?.oldSha ? archiveOf(deps, input, input.restore.oldSha) : Promise.resolve(null)
  ]);

  return { archive, oldArchive };
}

function logOpenSteps(path: OpenPath, timer: Laps): void {
  console.log(JSON.stringify({ event: 'sandbox_open_steps', path, ...timer.report() }));
}

export async function bootstrap(deps: Deps, name: string, share: SharedSession, input: BootInput, useSpare = false, place: Place = LEGACY_PLACE, prepared?: BootPrepared): Promise<void> {
  const env = prepared?.env ?? (await envOf(deps, share, hostedOf(input)));
  const hostPackage = deps.host.bytes ? HOST_TARBALL : deps.host.spec;
  const appHint = appHintOf(input.project.name);

  if (deps.host.bytes) {
    await deps.provider.write(name, HOST_TARBALL, deps.host.bytes);
  }

  const archives = prepared?.archives ?? (await archivesOf(deps, input));
  const restore = input.restore ? { link: input.restore.link, kind: input.restore.kind, old: input.restore.oldSha ? { sha: input.restore.oldSha, archive: archives.oldArchive } : null } : null;
  const runEnv = {
    ...env,
    ...(useSpare && { [ASSIGN_BODY_ENV]: JSON.stringify({ env: { ...env, ...(appHint && { FEEGA_APP_HINT: appHint }), ...(input.appDir && { FEEGA_APP: input.appDir }) } }) }),
    ...(prepared?.credentialBody && { [CREDENTIAL_BODY_ENV]: prepared.credentialBody })
  };

  const wipe = place === LEGACY_PLACE ? '' : `${lastRunWipe(place)} ${pathsOf(place).marks}\n`;
  await deps.provider.run(name, { cmd: 'bash', args: ['-c', `${wipe}${bootstrapScript({ repo: input.project.repo, sha: fetchShaOf(input) as string, hostPackage, appDir: input.appDir ?? null, appHint, archive: archives.archive, restore, useSpare }, place)}`], env: runEnv, detached: true });
  if (place === LEGACY_PLACE) {
    void watchSettling(deps, name, env);
  }
}

const WEB_ORIGIN = 'https://oh.feega.app';

async function watchSettling(deps: Deps, name: string, env: Record<string, string>): Promise<void> {
  await deps.provider.run(name, { cmd: 'bash', args: ['-c', settleWatcher(deps.webOrigin ?? WEB_ORIGIN)], env }).catch(() => undefined);
}

export enum Switched {
  Restarted = 'restarted',
  NotRunning = 'not_running'
}

export type SwitchInput = { projectId: string; projectName: string; orgId: string; userId: string; appDir: string | null };

async function restartOnNewShare(deps: Deps, row: SandboxRow, input: SwitchInput): Promise<SharedSession> {
  const dead = row.shareSessionId as string;
  const { projectId, projectName, orgId, userId, appDir } = input;
  const share = await deps.shares.start({ orgId, hostId: userId, projectName, projectId }, deps.nowMs());

  await deps.store.patch(row.id, SERVING_STATES, { shareSessionId: share.sid });
  await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', hostRestart(appDir, appHintOf(projectName))], env: await envOf(deps, share, { userId, orgId, projectId }), detached: true });
  await deps.shares.close(dead, deps.nowMs()).catch(() => undefined);

  return share;
}

export async function switchApp(deps: Deps, input: SwitchInput): Promise<Switched> {
  const row = await deps.store.byProject(input.projectId);
  if (!row || !SERVING_STATES.includes(row.state) || !row.shareSessionId) {
    return Switched.NotRunning;
  }

  const share = await deps.shares.session(row.shareSessionId);
  if (!share || share.ended) {
    return Switched.NotRunning;
  }

  await restartOnNewShare(deps, row, input);

  return Switched.Restarted;
}

export async function fail(deps: Deps, row: SandboxRow, stage: string): Promise<void> {
  const rebuiltOver = BUILDING_STATES.has(row.state) ? await rebuiltFrom(deps, row) : null;
  if (!(await confirmedStopped(deps, row.providerName))) {
    await noteReconcile(deps, ReconcileAction.StopUnverified, { row, providerName: row.providerName }, `still running after ${STOP_ATTEMPTS} stops while failing at ${stage}`);
  }
  await bookSessions(deps, row);
  await deps.store.move(row.id, statesFrom(SandboxState.Failed), SandboxState.Failed, { failedStage: stage, stoppedAtMs: deps.nowMs() });
  if (rebuiltOver) {
    await retreatTo(deps, row, rebuiltOver, SandboxState.Failed);
  }
}

const isThere = async (deps: Deps, name: string): Promise<boolean> => {
  const view = await deps.provider.view(name).catch(() => null);

  return view !== null && view.state !== RunState.Missing;
};

type Old = { name: string; baseSha: string | null };

const markOf = (row: SandboxRow): string => `${row.providerName} ${row.baseSha ?? ''}`.trim();

async function rebuiltFrom(deps: Deps, row: SandboxRow): Promise<Old | null> {
  const answer = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', rebuildMarkProbe()] }).catch(() => null);
  const [old, baseSha = null] = (answer?.stdout.trim() ?? '').split(' ');
  const known = namesOf(row.orgId, row.projectId).includes(old) && old !== row.providerName;

  return known && (await isThere(deps, old)) ? { name: old, baseSha } : null;
}

async function discard(deps: Deps, row: SandboxRow): Promise<void> {
  if (KEEPS_DISK[row.provider] && (await diskOf(machinesOf(deps), row, row.providerName)) !== Disk.Stored) {
    await noteReconcile(deps, ReconcileAction.KeepOld, { row, providerName: row.providerName }, 'its disk is not proven stored elsewhere');

    return;
  }

  await deps.provider.remove(row.providerName).catch(() => undefined);
}

async function retreatTo(deps: Deps, row: SandboxRow, old: Old, state: SandboxState): Promise<void> {
  await discard(deps, row);
  await markDisk(machinesOf(deps), row, old.name, Disk.Unproven);
  await deps.store.patch(row.id, [state], { providerName: old.name, ...(old.baseSha && { baseSha: old.baseSha }) });
}

export async function carriedOver(deps: Deps, name: string, place: Place = LEGACY_PLACE): Promise<boolean> {
  const answer = await deps.provider.run(name, { cmd: 'bash', args: ['-c', carriedProbe(place)] }).catch(() => null);

  return answer !== null && carriedAll(answer.stdout);
}

type TakenOther = { saving: Saving; private: Private | null };
type TakenLeft = { place: Place; private: Private | null };
type TakenAll = Taken & { others: TakenOther[]; left: TakenLeft[] };

const NO_PRIVATE: TakenAll = { private: { list: '', bytes: null, chats: null }, disk: Disk.Stored, others: [], left: [] };
const NO_CHATS = '{}';

async function takeOld(deps: Deps, row: SandboxRow): Promise<TakenAll> {
  const machines = machinesOf(deps);
  const others = await neighboursOf(deps, row, NeighbourScope.All);
  const places = (await neighboursOf(deps, row, NeighbourScope.Left)).map((one) => one.place);
  const { taken, waiting } = await takeDisks(machines, [row, ...others], places);
  const own = taken[0];
  const leftRead = waiting.every((one) => one !== null);
  await markDisk(machines, row, row.providerName, leftRead ? own.disk : Disk.Unproven);

  const kept: TakenOther[] = [];
  let disk = own.disk;
  for (const [index, one] of others.entries()) {
    const oneTaken = taken[index + 1];
    await markDisk(machines, one, row.providerName, oneTaken.disk);
    if (oneTaken.disk !== Disk.Stored) {
      disk = Disk.Unproven;
    }
    kept.push({ saving: one, private: oneTaken.private });
  }

  return { private: own.private, disk, others: kept, left: places.map((place, index) => ({ place, private: waiting[index] })) };
}

async function handOver(deps: Deps, name: string, kept: Private | null, place: Place = LEGACY_PLACE): Promise<void> {
  if (!kept) {
    return;
  }

  const p = pathsOf(place);
  if (kept.bytes) {
    await deps.provider.write(name, p.private, kept.bytes);
  }
  const chats = kept.chats ?? (isLegacy(place) ? null : NO_CHATS);
  if (chats) {
    await deps.provider.write(name, p.chats, chats);
  }

  await deps.provider.write(name, p.privateList, kept.list);
}

async function workIsKept(deps: Deps, row: SandboxRow, projectId = row.projectId): Promise<boolean> {
  const saved = (await deps.saved?.get(projectId)) ?? null;
  const untouched = saved === null && row.lastActivityAtMs === null;

  return untouched || holderOf(saved, row.lastActivityAtMs ?? 0) !== Holder.None;
}

async function isTaken(deps: Deps, row: SandboxRow, name: string): Promise<boolean> {
  if (KEEPS_DISK[row.provider]) {
    return allProven(deps, row, name);
  }
  if (!(await workIsKept(deps, row))) {
    return false;
  }

  for (const one of await neighboursOf(deps, row, NeighbourScope.All)) {
    if (!(await workIsKept(deps, row, one.projectId))) {
      return false;
    }
  }

  return true;
}

async function retireOld(deps: Deps, row: SandboxRow): Promise<void> {
  const old = (await rebuiltFrom(deps, row))?.name;
  if (!old) {
    return;
  }

  await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', clearRebuildMark()] }).catch(() => undefined);
  const answers = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', holdsWorkProbe()] }).catch(() => null);
  const others = await neighboursOf(deps, row, NeighbourScope.All).catch(() => null);
  const left = await neighboursOf(deps, row, NeighbourScope.Left).catch(() => null);
  if (!others || !left || answers?.exitCode !== 0 || !(await isTaken(deps, row, old)) || !(await carriedOver(deps, row.providerName))) {
    await noteReconcile(deps, ReconcileAction.KeepOld, { row, providerName: old }, 'the new machine does not hold the work yet');

    return;
  }
  for (const one of [...others, ...left]) {
    if (!(await carriedOver(deps, row.providerName, one.place))) {
      await noteReconcile(deps, ReconcileAction.KeepOld, { row, providerName: old }, 'the new machine does not hold the work yet');

      return;
    }
  }

  await bookSessions(deps, { ...row, providerName: old }).catch(() => []);
  await deps.provider.remove(old).catch((error) => noteReconcile(deps, ReconcileAction.KeepOld, { row, providerName: old }, `old machine not removed: ${String(error)}`));
}

async function restoring(deps: Deps, input: OpenInput, saved: SavedWork, copy: { path: string; baseSha: string }): Promise<Starting> {
  const own = isOwnRepo(input.project.repo);
  const head = own ? EMPTY_TREE : (input.sha ?? copy.baseSha);
  let link: string;
  try {
    link = await (deps.copies as CopyStore).link(copy.path);
  } catch (error) {
    if (own) {
      throw new NotReady('saved copy unreadable');
    }
    throw error;
  }
  await (deps.saved && change(deps.saved, input.project.id, (now) => ({ ...(now ?? saved), baseSha: head, autosave: { ...(now ?? saved).autosave, savedTree: null, seenTree: null } })));

  return { ...input, sha: head, resumeSha: null, restore: { link, kind: kindOfCopy(copy.path), oldSha: own || head === copy.baseSha ? null : copy.baseSha } };
}

async function ownCopyOf(deps: Deps, input: OpenInput, saved: SavedWork): Promise<{ path: string; baseSha: string }> {
  if (!deps.copies || !saved.copy) {
    throw new NotReady('saved copy unavailable');
  }

  const stored = await deps.copies.list(`${input.orgId}/${input.project.id}/`).catch(() => null);
  const path = stored?.some((entry) => entry.path === saved.copy!.path) ? saved.copy.path : null;
  if (!path) {
    throw new NotReady('saved copy missing');
  }

  return { path, baseSha: EMPTY_TREE };
}

async function carriedCopy(deps: Deps, input: OpenInput, saved: SavedWork | null): Promise<{ path: string; baseSha: string } | null> {
  if (!carryOnEnabled(deps.env) || !deps.copies || saved?.copy || saved?.lastSha) {
    return null;
  }

  try {
    const listed = await deps.copies.list(carryCopyPrefix({ orgId: input.orgId, projectId: input.project.id, person: input.userId }));
    const newest = listed.sort((a, b) => b.updatedAtMs - a.updatedAtMs)[0];
    if (!newest) {
      return null;
    }

    const delta = JSON.parse(gunzipSync(await deps.copies.read(newest.path)).toString()) as Delta;

    return { path: newest.path, baseSha: delta.base };
  } catch {
    return null;
  }
}

export async function startingFrom(deps: Deps, input: OpenInput): Promise<Starting> {
  const saved = (await deps.saved?.get(input.project.id)) ?? null;
  if (isOwnRepo(input.project.repo)) {
    if (saved?.copy) {
      return restoring(deps, input, saved, await ownCopyOf(deps, input, saved));
    }
    if ((await deps.copies?.list(`${input.orgId}/${input.project.id}/`).catch(() => null))?.length !== 0) {
      throw new NotReady('saved copy not named');
    }

    return { ...input, sha: EMPTY_TREE, resumeSha: null };
  }

  if (saved?.copy && deps.copies && copyIsNewest(saved)) {
    const stored = await storedCopyOf(deps.copies, { orgId: input.orgId, projectId: input.project.id }, saved);
    if (stored) {
      return restoring(deps, input, saved, { path: stored, baseSha: await baseOfCopy(deps.copies, stored, saved.baseSha) });
    }
  }

  const carried = await carriedCopy(deps, input, saved);
  if (carried) {
    return restoring(deps, input, saved ?? emptySaved(input.orgId, input.sha ?? carried.baseSha, deps.nowMs()), carried);
  }

  const start = await startPointOf({ gh: (await deps.github?.(input.orgId)) ?? null, store: deps.saved ?? memorySaved(), project: { id: input.project.id, repo: input.project.repo, orgId: input.orgId, name: input.project.name }, saved, headSha: input.sha, person: carryOnEnabled(deps.env) ? input.userId : null, nowMs: deps.nowMs() });

  return { ...input, sha: start.sha ?? input.sha, resumeSha: start.resumeSha };
}

async function resumable(deps: Deps, row: SandboxRow, input: OpenInput): Promise<{ asleep: boolean } | null> {
  const sameKind = row.provider === (deps.kind ?? ProviderKind.Vercel);
  if (row.state !== SandboxState.Stopped || !sameKind || !KEEPS_DISK[row.provider] || !row.baseSha || !input.sha) {
    return null;
  }
  if (row.baseSha !== input.sha && carryOnEnabled(deps.env)) {
    return null;
  }

  const view = await deps.provider.view(row.providerName).catch(() => null);

  return view?.state === RunState.Stopped ? { asleep: view.asleep === true } : null;
}

async function rejoined(deps: Deps, name: string, env: Record<string, string>, credBody: string | null = null): Promise<boolean> {
  const share = { sid: env.FEEGA_SHARE_SID, hostToken: env.FEEGA_SHARE_HOST_TOKEN, url: env.FEEGA_SHARE_URL, expiresAt: env.FEEGA_SHARE_EXPIRES_AT };
  const prefix = credBody ? `${credentialWriteLines().join('\n')}\n` : '';
  const runEnv = { [REJOIN_BODY_ENV]: JSON.stringify(share), [ENV_PRINT_ENV]: env[ENV_PRINT_ENV], ...(credBody && { [CREDENTIAL_BODY_ENV]: credBody }) };

  try {
    const { exitCode } = await deps.provider.run(name, { cmd: 'bash', args: ['-c', `${prefix}${rejoinScript()}`], env: runEnv });

    return exitCode === 0;
  } catch {
    return false;
  }
}

const READ_AT_START = /(^|\/)(\.[^/]+|package\.json|[jt]sconfig[^/]*\.json|[^/]+\.config\.[cm]?[jt]s)$/;

const keepsSite = (update: UpdateReport | null): boolean => update !== null && update.installDirs.length === 0 && ![...update.written, ...update.removed].some((path) => READ_AT_START.test(path));

async function reportOfRun(deps: Deps, name: string, script: string): Promise<UpdateReport | null> {
  try {
    const done = await deps.provider.run(name, { cmd: 'bash', args: ['-c', script] });

    return done.exitCode === 0 ? (reportOf(done.stdout) ?? EMPTY_REPORT) : null;
  } catch {
    return null;
  }
}

async function updateByDelta(deps: Deps, name: string, input: OpenInput, from: string, to: string): Promise<UpdateReport | null> {
  const ticket = await deps.archive!.issue({ orgId: input.orgId, repo: input.project.repo, sha: to });

  return reportOfRun(deps, name, deltaScript({ fetchDelta: deltaFetchLine({ repo: input.project.repo, from, to, ticket, url: deps.archive!.deltaUrl as string, file: UPDATE_DELTA_FILE }) }));
}

const ATTRIBUTES_FILE = /(^|\/)\.gitattributes$/;
const REWRITES_FILES = /\b(eol=crlf|filter=|export-subst|ident\b|working-tree-encoding=)/;

async function rewritesFiles(gh: GithubSave, repo: string, entries: BaseEntry[]): Promise<boolean> {
  const found = entries.filter((entry) => ATTRIBUTES_FILE.test(entry.path));
  if (found.length && !gh.readBlob) {
    return true;
  }

  const texts = await Promise.all(found.map(async (entry) => Buffer.from(await gh.readBlob!(repo, entry.sha), 'base64').toString('utf8')));

  return texts.some((text) => REWRITES_FILES.test(text));
}

async function oldShasOf(deps: Deps, input: OpenInput, sha: string): Promise<Record<string, string> | null> {
  try {
    const gh = await deps.github?.(input.orgId);
    if (!gh) {
      return null;
    }

    const entries = await gh.baseEntries(input.project.repo, sha);
    if (await rewritesFiles(gh, input.project.repo, entries)) {
      return null;
    }

    return shasOfEntries(entries);
  } catch {
    return null;
  }
}

async function updateByTree(deps: Deps, name: string, input: OpenInput, from: string, to: string): Promise<UpdateReport | null> {
  const shas = await oldShasOf(deps, input, from);
  if (!shas) {
    return null;
  }

  try {
    await deps.provider.write(name, UPDATE_OLD_SHAS, JSON.stringify(shas));
    const archive = await archiveOf(deps, input, to);

    return await reportOfRun(deps, name, treeUpdateScript({ fetchNew: fetchLine(input.project.repo, to, archive, UPDATE_NEW_ARCHIVE) }));
  } catch {
    return null;
  }
}

async function updateDisk(deps: Deps, name: string, row: SandboxRow, input: OpenInput): Promise<UpdateReport | null> {
  if (isOwnRepo(input.project.repo)) {
    return null;
  }

  const [from, to] = [row.baseSha as string, input.sha as string];

  try {
    const quick = deps.archive?.deltaUrl ? await updateByDelta(deps, name, input, from, to) : null;
    if (quick) {
      return quick;
    }

    const byTree = await updateByTree(deps, name, input, from, to);
    if (byTree) {
      return byTree;
    }

    const [oldArchive, newArchive] = await Promise.all([archiveOf(deps, input, from), archiveOf(deps, input, to)]);

    return await reportOfRun(deps, name, updateScript({ fetchOld: fetchLine(input.project.repo, from, oldArchive, UPDATE_OLD_ARCHIVE), fetchNew: fetchLine(input.project.repo, to, newArchive, UPDATE_NEW_ARCHIVE) }));
  } catch {
    return null;
  }
}

const EMPTY_REPORT: UpdateReport = { clashes: [], installDirs: [], written: [], removed: [] };

async function noteUpdate(deps: Deps, input: OpenInput, clashes: Clash[], movedTo: string | null): Promise<void> {
  if (!deps.saved || (clashes.length === 0 && movedTo === null)) {
    return;
  }

  await change(deps.saved, input.project.id, (now) => {
    const saved = now ?? emptySaved(input.orgId, movedTo ?? (input.sha as string), deps.nowMs());
    const rebased = movedTo === null ? saved.autosave : { ...saved.autosave, savedTree: null, seenTree: null };

    return { ...saved, baseSha: movedTo ?? saved.baseSha, autosave: rebased, clashes: [...(saved.clashes ?? []), ...clashes] };
  });
}

async function resumed(deps: Deps, row: SandboxRow, claimed: SandboxRow, input: OpenInput, timer: Laps = laps()): Promise<boolean> {
  const t0 = performance.now();
  const resumableAt = performance.now();
  const target = await resumable(deps, row, input);
  const resumableMs = msSince(resumableAt);
  if (!target) {
    return false;
  }

  const name = row.providerName;
  const startAt = performance.now();
  const [startedRes, shareRes, envRes, savedRes, credRes] = await Promise.allSettled([
    timer.span('machineMs', () => startFitted(deps, row, input)),
    timer.span('shareMs', async () => {
      const created = await sharedFor(deps, input);
      await deps.store.patch(claimed.id, [SandboxState.Creating], { shareSessionId: created.sid });

      return created;
    }),
    timer.span('envMs', () => envInputsOf(deps, hostedOf(input))),
    deps.saved?.get(input.project.id) ?? Promise.resolve(null),
    timer.span('credentialTokenMs', () => issueCredential(deps, claimed))
  ]);
  const startMs = msSince(startAt);
  const share = shareRes.status === 'fulfilled' ? shareRes.value : null;
  const { running: started, size } = startedRes.status === 'fulfilled' ? startedRes.value : { running: false, size: row.size };
  const slept = target.asleep && size === row.size;
  if (!started) {
    await dropShare(deps, claimed, share);
    console.log(JSON.stringify({ event: 'sandbox_reopen_times', slept, behind: false, inPlace: false, ok: false, reason: 'not_running', totalMs: msSince(t0), resumableMs, startMs }));

    return false;
  }
  if (shareRes.status === 'rejected') {
    await deps.provider.stop(name).catch(() => undefined);
    throw shareRes.reason;
  }

  const abort = async (stop: boolean, reason: string, extra: Record<string, number> = {}): Promise<false> => {
    await dropShare(deps, claimed, share);
    if (stop) {
      await deps.provider.stop(name).catch(() => undefined);
    }
    console.log(JSON.stringify({ event: 'sandbox_reopen_times', slept, behind: false, inPlace: false, ok: false, reason, totalMs: msSince(t0), resumableMs, startMs, ...extra }));

    return false;
  };

  try {
    const quickAt = performance.now();
    const hostPackage = deps.host.bytes ? null : deps.host.spec;
    const { stdout } = await deps.provider.run(name, { cmd: 'bash', args: ['-c', reopenQuickScript({ slept, hostPackage })] });
    const quick = parseReopenQuick(stdout);
    const quickMs = msSince(quickAt);
    if (!quick.filesOk) {
      return await abort(true, 'files_missing', { quickMs });
    }

    const { ok: hostOk, fetchHostMs } = await resolveHost(deps, name, quick.host);
    if (!hostOk) {
      return await abort(false, 'host_failed', { quickMs, fetchHostMs });
    }

    const extendAt = performance.now();
    let extendMs = 0;
    const extendTask = deps.provider.extend(name, SANDBOX_TIMEOUT_MS).then((view) => {
      extendMs = msSince(extendAt);

      return view;
    });
    extendTask.catch(() => undefined);

    const saved = savedRes.status === 'fulfilled' ? savedRes.value : undefined;
    const webAt = performance.now();
    const brought = await bringWebEdits(machinesOf(deps), row, saved).catch(() => null);
    const webEditsMs = msSince(webAt);
    if (!brought) {
      await extendTask.catch(() => undefined);

      return await abort(true, 'web_edits_failed', { quickMs, fetchHostMs, webEditsMs, extendMs });
    }

    const behind = row.baseSha !== input.sha;
    const updateAt = performance.now();
    const update = behind ? await updateDisk(deps, name, row, input) : EMPTY_REPORT;
    const updateMs = msSince(updateAt);
    await noteUpdate(deps, input, [...brought, ...(update ? update.clashes : [behindClash()])], behind && update ? (input.sha as string) : null);

    const view = await extendTask;
    const nowMs = deps.nowMs();
    const moveAt = performance.now();
    const moved = await timer.span('storeMoveMs', () => deps.store.move(claimed.id, [SandboxState.Creating], SandboxState.Starting, { size, shareSessionId: share!.sid, hostVersion: deps.host.spec, providerSessionId: view.sessionId, startedAtMs: nowMs, deadlineAtMs: view.deadlineMs, stoppedAtMs: null, ...(behind && update && { baseSha: input.sha }) }));
    const moveMs = msSince(moveAt);
    if (!moved) {
      await abort(true, 'move_lost', { quickMs, fetchHostMs, webEditsMs, updateMs, extendMs, moveMs });

      return true;
    }
    if (row.shareSessionId && row.shareSessionId !== share!.sid) {
      await deps.shares.close(row.shareSessionId, nowMs).catch(() => undefined);
    }

    await timer.span('bookMs', () => recordStart(deps, moved, view.sessionId, nowMs));
    if (credRes.status === 'rejected') {
      throw credRes.reason;
    }
    if (envRes.status === 'rejected') {
      throw envRes.reason;
    }
    const credentialMs = 0;
    const env = await timer.span('envMs', () => buildEnv(deps, share!, hostedOf(input), envRes.value));
    const credBody = credRes.value ? credentialBodyOf(credRes.value) : null;
    const credPrefix = credBody ? `${credentialWriteLines().join('\n')}\n` : '';
    const runEnv = credBody ? { ...env, [CREDENTIAL_BODY_ENV]: credBody } : env;
    const sameHost = row.hostVersion === deps.host.spec;
    let inPlace = false;
    let rejoinMs = 0;
    const watcherMs = 0;
    const startOrRejoin = async () => {
      const at = performance.now();
      await timer.span('bootCommandMs', async () => {
        inPlace = slept && sameHost && keepsSite(update) && (await rejoined(deps, name, env, credBody));
        if (!inPlace) {
          const restart = hostRestart(input.appDir ?? null, appHintOf(input.project.name));
          await deps.provider.run(name, { cmd: 'bash', args: ['-c', `${credPrefix}${[...(update?.installDirs.length ? [reinstallScript(update.installDirs)] : []), restart].join('\n')}`], env: runEnv, detached: true });
        }
      });
      rejoinMs = msSince(at);
    };
    await startOrRejoin();
    void watchSettling(deps, name, env);
    timer.add('startingPointMs', 0);
    timer.add('archiveLinkMs', 0);
    timer.add('credentialWriteMs', 0);
    logOpenSteps(OpenPath.Wake, timer);

    console.log(JSON.stringify({ event: 'sandbox_reopen_times', slept, behind, inPlace, ok: true, totalMs: msSince(t0), resumableMs, startMs, quickMs, fetchHostMs, webEditsMs, updateMs, extendMs, moveMs, credentialMs, rejoinMs, watcherMs }));

    return true;
  } catch (error) {
    await dropShare(deps, claimed, share);
    throw error;
  }
}

async function clearLeftover(deps: Deps, name: string, row: SandboxRow): Promise<void> {
  if ((await deps.provider.view(name)).state === RunState.Missing) {
    return;
  }
  if (KEEPS_DISK[row.provider] && !(await allProven(deps, row, name))) {
    throw new Error('leftover machine disk is not proven stored');
  }

  await bookSessions(deps, { ...row, providerName: name }).catch(() => []);
  await deps.provider.remove(name);
}

const LEAST_BILLED_MINUTES = 1;

const STOPPED_BY_SOMEONE: ReadonlySet<SandboxState> = new Set([SandboxState.Stopping, SandboxState.Stopped]);

async function create(deps: Deps, input: OpenInput, row: SandboxRow | null): Promise<Opened> {
  const timer = laps();
  const nowMs = deps.nowMs();
  let name = row ? row.providerName : nameOf(input.orgId, input.project.id);

  const claimed = await timer.span('claimMs', () =>
    row
      ? deps.store.move(row.id, [SandboxState.Stopped, SandboxState.Failed, SandboxState.Deleted], SandboxState.Creating, { failedStage: null, startedAtMs: nowMs, chargedMinutes: 0, capStopAtMs: null, shareSessionId: null })
      : deps.store.insert({ orgId: input.orgId, projectId: input.project.id, provider: deps.kind ?? ProviderKind.Vercel, providerName: name, region: deps.region, repo: input.project.repo, shareSessionId: null, hostVersion: deps.host.spec, createdBy: input.userId, baseSha: input.sha }, nowMs)
  );
  if (!claimed) {
    return opened(Outcome.Busy, await deps.store.byProject(input.project.id));
  }

  let made = false;
  let share: SharedSession | null = null;
  try {
    if (!input.personalOf && (!row || row.state === SandboxState.Deleted)) {
      const cleared = await clearHosted(deps, input.project.id);
      if (cleared) {
        await deps.store.move(claimed.id, [SandboxState.Creating], SandboxState.Deleted, { stoppedAtMs: nowMs });

        return cleared;
      }
    }

    if (row && (await resumed(deps, row, claimed, input, timer))) {
      const current = await deps.store.byProject(input.project.id);

      return opened(Outcome.Started, current, current?.shareSessionId);
    }

    if (row) {
      const next = await successorOf(deps, row);
      if (!next) {
        await deps.store.move(claimed.id, [SandboxState.Creating], row.state, { failedStage: row.failedStage, chargedMinutes: LEAST_BILLED_MINUTES, capStopAtMs: row.capStopAtMs, shareSessionId: null });

        return refused(Refusal.UnsavedChanges);
      }
      name = next;
    }

    const old = row && KEEPS_DISK[row.provider] ? await takeOld(deps, row) : NO_PRIVATE;
    const shareTask = timer.span('shareMs', async () => {
      const created = await sharedFor(deps, input);
      await deps.store.patch(claimed.id, [SandboxState.Creating], { shareSessionId: created.sid });

      return created;
    });
    const envInputsTask = timer.span('envMs', () => envInputsOf(deps, hostedOf(input)));
    const credTask = timer.span('credentialTokenMs', () => issueCredential(deps, claimed));
    shareTask.catch(() => undefined);
    envInputsTask.catch(() => undefined);
    credTask.catch(() => undefined);

    let starting: Starting;
    try {
      starting = await timer.span('startingPointMs', () => startingFrom(deps, input));
      if (row) {
        await clearLeftover(deps, name, claimed);
        await deps.store.patch(claimed.id, [SandboxState.Creating], { provider: deps.kind ?? ProviderKind.Vercel });
      }
    } catch (error) {
      const [settledShare] = await Promise.allSettled([shareTask, envInputsTask, credTask]);
      if (settledShare.status === 'fulfilled') {
        await dropShare(deps, claimed, settledShare.value);
      }
      throw error;
    }

    const archiveTask = timer.span('archiveLinkMs', () => archivesOf(deps, { ...input, sha: starting.sha, resumeSha: starting.resumeSha, restore: starting.restore }));
    const machineTask = timer.span('machineMs', () =>
      machineFor(deps, { size: sizeFor(deps, input), name, tags: { app: TAG_APP, org: input.orgId, project: input.project.id }, timeoutMs: SANDBOX_TIMEOUT_MS, networkPolicy: networkPolicyOf({ github: brokeringOf(deps, starting) }), baseSnapshotId: deps.baseSnapshotId })
    );
    archiveTask.catch(() => undefined);
    machineTask.catch(() => undefined);

    const [shareRes, envInputsRes, credRes, archiveRes, machineRes] = await Promise.allSettled([shareTask, envInputsTask, credTask, archiveTask, machineTask]);
    if (machineRes.status === 'fulfilled') {
      made = true;
    }
    if (shareRes.status === 'fulfilled') {
      share = shareRes.value;
    }
    if (shareRes.status === 'rejected') {
      throw shareRes.reason;
    }
    if (machineRes.status === 'rejected') {
      throw machineRes.reason;
    }
    if (envInputsRes.status === 'rejected') {
      throw envInputsRes.reason;
    }
    if (credRes.status === 'rejected') {
      throw credRes.reason;
    }
    if (archiveRes.status === 'rejected') {
      throw archiveRes.reason;
    }

    const view = machineRes.value;
    if (row) {
      await deps.provider.write(name, REBUILD_MARK, markOf(row));
      await markDisk(machinesOf(deps), claimed, name, Disk.Unproven);
      await handOver(deps, name, old.private);
      for (const one of old.others) {
        await markDisk(machinesOf(deps), one.saving, name, Disk.Unproven);
        await handOver(deps, name, one.private, one.saving.place);
      }
      for (const one of old.left) {
        await handOver(deps, name, one.private, one.place);
      }
      await resetHosted(deps, row.id);
    }
    const moved = await timer.span('storeMoveMs', () =>
      deps.store.move(claimed.id, [SandboxState.Creating], SandboxState.Installing, { size: view.size, providerName: name, hostVersion: deps.host.spec, shareSessionId: share!.sid, providerSessionId: view.sessionId, startedAtMs: nowMs, deadlineAtMs: view.deadlineMs, baseSha: starting.sha, stoppedAtMs: null })
    );
    if (!moved) {
      await deps.provider.remove(name);
      await dropShare(deps, claimed, share);

      return opened(Outcome.Busy, await deps.store.byProject(input.project.id));
    }

    await timer.span('bookMs', () => recordStart(deps, moved, view.sessionId, nowMs));
    const env = await timer.span('envMs', () => buildEnv(deps, share!, hostedOf(input), envInputsRes.value));
    timer.add('credentialWriteMs', 0);
    await timer.span('bootCommandMs', () =>
      bootstrap(deps, name, share!, starting, Boolean(view.adopted), LEGACY_PLACE, {
        env,
        archives: archiveRes.value,
        credentialBody: credRes.value ? credentialBodyOf(credRes.value) : null
      })
    );
    logOpenSteps(view.adopted ? OpenPath.Adopt : OpenPath.Create, timer);

    return opened(Outcome.Started, moved, share!.sid);
  } catch (error) {
    await dropShare(deps, claimed, share);
    const now = await deps.store.byProject(input.project.id);
    if (made && now && STOPPED_BY_SOMEONE.has(now.state)) {
      return opened(Outcome.Busy, now);
    }

    console.error(JSON.stringify({ event: 'sandbox_create_failed', project: input.project.id, machine: name, rebuild: Boolean(row), made, reason: String(error).slice(0, ERROR_CHARS) }));
    await fail(deps, made ? { ...claimed, providerName: name } : claimed, FAILED_STAGE_CREATE);
    throw error;
  }
}

async function recordStart(deps: Deps, row: SandboxRow, sessionId: string | null, nowMs: number): Promise<void> {
  if (!sessionId) {
    return;
  }

  await deps.store.book({ providerSessionId: sessionId, sandboxId: row.id, orgId: row.orgId, projectId: row.projectId, startedAtMs: nowMs, stoppedAtMs: null, stopReason: null, durationMs: null, activeCpuMs: null, ingressBytes: null, egressBytes: null, costMicros: 0, costIsWorstCase: true, reconciledAtMs: null });
}

const lowercased = (input: OpenInput): OpenInput => ({ ...input, project: { ...input.project, repo: input.project.repo.toLowerCase() } });

export async function openSandbox(deps: Deps, opening: OpenInput): Promise<Opened> {
  const input = lowercased(opening);
  if (oneMachineOn(deps.env) && !input.personalOf && deps.machineProjects && deps.alone && deps.personalSpace) {
    if (await canHost({ env: deps.env, store: deps.store, projectId: input.project.id, orgId: input.orgId, personalOf: input.personalOf, alone: deps.alone })) {
      return openHosted(deps as HostedDeps, input);
    }
  }

  const why = REFUSAL_OF[availabilityOf(input.orgId, deps.env)];
  if (why) {
    return refused(why);
  }

  try {
    return await open(deps, input);
  } catch (error) {
    if (error instanceof NotReady) {
      return refused(Refusal.NotReady);
    }
    if (error instanceof NoRoom) {
      return refused(Refusal.NoMachines);
    }
    throw error;
  }
}

type Pass = { rival: SandboxRow | null } | { refusal: Opened };

async function passOf(deps: Deps, input: OpenInput): Promise<Pass> {
  const nowMs = deps.nowMs();
  const [live, sessions, paused] = await Promise.all([
    deps.store.live(),
    deps.store.userSessionsSince(input.userId, nowMs - DAY_WINDOW_MS - MAX_SESSION_MS),
    deps.store.pausedBy(input.userId, input.orgId)
  ]);
  const personalIds = await personalIdsOf(deps, live);
  const hostedLive = await hostedLiveOf(deps, input, live, personalIds);
  const liveFacts: LiveSandbox[] = [
    ...live.map((row) => ({ createdBy: row.createdBy, orgId: row.orgId, projectId: row.projectId, personal: personalIds.has(row.projectId) })),
    ...hostedLive
  ];
  const facts: Facts = { account: input.account, allowance: input.allowance, userId: input.userId, orgId: input.orgId, live: liveFacts, sessions, paused, nowMs, personalOf: input.personalOf ?? null };
  const gate = gateOf(facts);
  if (gate.open) {
    return { rival: null };
  }

  const projects = input.personalOf ? [] : live.filter((row) => !personalIds.has(row.projectId));
  const swap = gate.why === Denial.LimitConcurrent ? swapOf(facts, await rivalsOf(deps, input, projects)) : { takeover: Takeover.Refuse as const };
  if (swap.takeover === Takeover.Refuse) {
    return { refusal: refused(gate.why, gate.retryAtMs, undefined, recapOf(facts)) };
  }
  if (swap.takeover === Takeover.Ask) {
    return { refusal: refused(gate.why, gate.retryAtMs, swap.rival.projectId, recapOf(facts)) };
  }

  return { rival: live.find((row) => row.id === swap.rival.id) ?? null };
}

async function pause(deps: Deps, row: SandboxRow): Promise<{ projectId: string; stopped: StopResult }> {
  return { projectId: row.projectId, stopped: await stopSandbox(deps, row, StopCause.Swap) };
}

const SERVING_STATES: SandboxState[] = [SandboxState.Running, SandboxState.Warning];

async function leaseKept(deps: Deps, input: OpenInput): Promise<SandboxRow | null> {
  await activity(deps, { projectId: input.project.id, userId: input.userId });
  const kept = await deps.store.byProject(input.project.id);

  return kept && SERVING_STATES.includes(kept.state) ? kept : null;
}

async function reshare(deps: Deps, row: SandboxRow, input: OpenInput): Promise<Opened> {
  const share = await restartOnNewShare(deps, row, { projectId: input.project.id, projectName: input.project.name, orgId: input.orgId, userId: input.userId, appDir: input.appDir ?? null });
  if (!(await leaseKept(deps, input))) {
    return open(deps, input);
  }

  return opened(Outcome.Running, { ...row, shareSessionId: share.sid }, share.sid);
}

async function servesOtherApp(deps: Deps, row: SandboxRow, input: OpenInput): Promise<boolean> {
  if (input.appDir === null || input.appDir === undefined) {
    return false;
  }

  const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', appFileProbe()] }).catch(() => ({ stdout: '' }));

  return !appFileSays(stdout, input.appDir);
}

async function relayClosed(deps: Deps, row: SandboxRow | null): Promise<boolean> {
  if (!row?.shareSessionId || !SERVING_STATES.includes(row.state)) {
    return false;
  }

  return (await deps.shares.closed?.(row.shareSessionId)) === true;
}

async function startedTooOften(deps: Deps, row: SandboxRow): Promise<boolean> {
  const sessions = await deps.store.sessionsSince(row.orgId, deps.nowMs() - START_WINDOW_MS);

  return sessions.filter((session) => session.projectId === row.projectId).length >= MAX_STARTS;
}

function unwrap<T>(result: PromiseSettledResult<T>): T {
  if (result.status === 'rejected') {
    throw result.reason;
  }

  return result.value;
}

async function open(deps: Deps, input: OpenInput): Promise<Opened> {
  const row = await deps.store.byProject(input.project.id);
  if (row && (await relayClosed(deps, row))) {
    return reshare(deps, row, input);
  }

  if (row && SERVING_STATES.includes(row.state)) {
    if (await servesOtherApp(deps, row, input)) {
      return reshare(deps, row, input);
    }

    const kept = await leaseKept(deps, input);

    return kept ? opened(Outcome.Running, kept) : open(deps, input);
  }
  if (row && isLive(row.state)) {
    return opened(Outcome.Busy, row);
  }

  const [elsewhereRes, tooOftenRes, passRes, fullRes, hitRes, unusableRes] = await Promise.allSettled([
    deps.shares.hosting(input.project.id, deps.nowMs(), row?.shareSessionId ?? null),
    row?.state === SandboxState.Failed ? startedTooOften(deps, row) : Promise.resolve(false),
    passOf(deps, input),
    cloudFull(deps),
    headroom(deps, input.orgId),
    input.sha ? envRefusal(deps, input.project.id) : Promise.resolve(null)
  ]);

  const elsewhere = unwrap(elsewhereRes);
  if (elsewhere) {
    return opened(Outcome.Joined, null, elsewhere);
  }

  if (unwrap(tooOftenRes)) {
    return refused(Refusal.TooManyStarts);
  }

  const pass = unwrap(passRes);
  if ('refusal' in pass) {
    return pass.refusal;
  }

  if (unwrap(fullRes)) {
    return refused(Refusal.CloudFull);
  }

  const hit = unwrap(hitRes);
  if (hit) {
    await deps.ownerAlert?.(AlertKind.TeamCap, `Team ${input.orgId} reached its ${hit} Cloud cap and was refused a machine.`);

    return refused(CAP_REFUSAL[hit]);
  }
  if (!input.sha) {
    return refused(Refusal.NoCommit);
  }

  const unusable = unwrap(unusableRes);
  if (unusable) {
    return unusable;
  }

  const swap = pass.rival ? await pause(deps, pass.rival) : null;
  if (swap?.stopped === StopResult.Unsaved) {
    return refused(Refusal.UnsavedChanges, null, swap.projectId);
  }

  const cleared = input.personalOf ? null : await clearHosted(deps, input.project.id);
  if (cleared) {
    return cleared;
  }

  const paused = swap?.projectId ?? null;
  const started = await create(deps, input, row);

  return paused && started.outcome !== Outcome.Refused ? { ...started, paused } : started;
}

export async function bookSessions(deps: Deps, row: SandboxRow): Promise<ProviderSession[]> {
  const nowMs = deps.nowMs();
  const sessions = await deps.provider.sessions(row.providerName);

  for (const one of sessions) {
    const startedAtMs = one.startedAtMs ?? row.startedAtMs ?? nowMs;
    const finished = one.stoppedAtMs !== null;
    const { micros, worstCase } = finished ? bookSession({ durationMs: one.durationMs, activeCpuMs: one.activeCpuMs, deadlineWallMs: (row.deadlineAtMs ?? nowMs) - startedAtMs }, row.provider, row.size) : { micros: 0, worstCase: true };

    if (finished) {
      console.warn(JSON.stringify({ event: 'machine_session_margin', sandboxId: row.id, durationMs: one.durationMs, activeCpuMs: one.activeCpuMs, costMicros: micros, millicreditsCharged: Math.floor((one.durationMs ?? 0) / MINUTE_MS) * millicreditsPerMinute(machineProviderOf(row.provider) ?? MachineProvider.Vercel, row.size) }));
    }

    await deps.store.book({ providerSessionId: one.id, sandboxId: row.id, orgId: row.orgId, projectId: row.projectId, startedAtMs, stoppedAtMs: one.stoppedAtMs, stopReason: null, durationMs: one.durationMs, activeCpuMs: one.activeCpuMs, ingressBytes: one.ingressBytes, egressBytes: one.egressBytes, costMicros: micros, costIsWorstCase: worstCase, reconciledAtMs: finished ? nowMs : null });
  }

  return sessions;
}

function stopOf(sessions: ProviderSession[], row: SandboxRow, nowMs: number): number {
  const stops = sessions.flatMap((one) => (one.stoppedAtMs === null || one.stoppedAtMs < (row.startedAtMs ?? 0) ? [] : [Math.min(one.stoppedAtMs, nowMs)]));

  return stops.length ? Math.max(...stops) : nowMs;
}

export async function closeRow(deps: Deps, row: SandboxRow): Promise<void> {
  const sessions = await bookSessions(deps, row);
  const snapshotBytes = await deps.provider.snapshotBytes(row.providerName).catch(() => null);

  await deps.store.move(row.id, statesFrom(SandboxState.Stopped), SandboxState.Stopped, { stoppedAtMs: stopOf(sessions, row, deps.nowMs()), ...(snapshotBytes !== null && { snapshotBytes }) });

  if (row.shareSessionId) {
    await deps.shares.close(row.shareSessionId, deps.nowMs());
  }
}

export enum StopResult {
  Kept = 'kept',
  Stopped = 'stopped',
  Unverified = 'unverified',
  Unsaved = 'unsaved'
}

export enum StopCause {
  User = 'user',
  Confirmed = 'confirmed',
  Swap = 'swap',
  Idle = 'idle',
  Overdue = 'overdue',
  Expired = 'expired',
  Capped = 'capped',
  Restop = 'restop',
  Stray = 'stray',
  Credits = 'credits',
  Forced = 'forced'
}

enum Discard {
  Refuse = 'refuse',
  Allow = 'allow'
}

const DISCARD_OF: Record<StopCause, Discard> = {
  [StopCause.User]: Discard.Refuse,
  [StopCause.Confirmed]: Discard.Allow,
  [StopCause.Swap]: Discard.Refuse,
  [StopCause.Idle]: Discard.Refuse,
  [StopCause.Overdue]: Discard.Refuse,
  [StopCause.Expired]: Discard.Allow,
  [StopCause.Capped]: Discard.Allow,
  [StopCause.Restop]: Discard.Allow,
  [StopCause.Stray]: Discard.Allow,
  [StopCause.Credits]: Discard.Refuse,
  [StopCause.Forced]: Discard.Allow
};

enum Park {
  Stop = 'stop',
  Sleep = 'sleep'
}

enum Proof {
  Take = 'take',
  Skip = 'skip'
}

const PARK_OF: Record<StopCause, { park: Park; proof: Proof }> = {
  [StopCause.User]: { park: Park.Stop, proof: Proof.Take },
  [StopCause.Confirmed]: { park: Park.Stop, proof: Proof.Skip },
  [StopCause.Swap]: { park: Park.Stop, proof: Proof.Skip },
  [StopCause.Idle]: { park: Park.Sleep, proof: Proof.Take },
  [StopCause.Overdue]: { park: Park.Sleep, proof: Proof.Take },
  [StopCause.Expired]: { park: Park.Stop, proof: Proof.Skip },
  [StopCause.Capped]: { park: Park.Stop, proof: Proof.Skip },
  [StopCause.Restop]: { park: Park.Stop, proof: Proof.Skip },
  [StopCause.Stray]: { park: Park.Stop, proof: Proof.Skip },
  [StopCause.Credits]: { park: Park.Stop, proof: Proof.Skip },
  [StopCause.Forced]: { park: Park.Stop, proof: Proof.Skip }
};

enum SaveMode {
  Required = 'required',
  Once = 'once',
  Skip = 'skip'
}

const SAVE_MODE: Record<StopCause, SaveMode> = {
  [StopCause.User]: SaveMode.Required,
  [StopCause.Confirmed]: SaveMode.Once,
  [StopCause.Swap]: SaveMode.Required,
  [StopCause.Idle]: SaveMode.Required,
  [StopCause.Overdue]: SaveMode.Required,
  [StopCause.Expired]: SaveMode.Required,
  [StopCause.Capped]: SaveMode.Required,
  [StopCause.Restop]: SaveMode.Skip,
  [StopCause.Stray]: SaveMode.Skip,
  [StopCause.Credits]: SaveMode.Required,
  [StopCause.Forced]: SaveMode.Once
};

async function resetHosted(deps: Deps, sandboxId: string): Promise<void> {
  if (!deps.machineProjects) {
    return;
  }

  const rows = await deps.machineProjects.list(sandboxId);
  for (const proj of rows) {
    if (proj.state === SandboxState.Stopped || proj.state === SandboxState.Deleted || proj.state === SandboxState.Failed || proj.state === SandboxState.Creating) {
      continue;
    }
    await deps.machineProjects.move(proj.id, proj.state, { state: SandboxState.Creating, startedAtMs: null, shareSessionId: null });
  }
}

async function saveNeighbours(deps: Deps, row: SandboxRow, mode: SaveMode): Promise<boolean> {
  const list = await neighboursOf(deps, row, NeighbourScope.Active);
  let ok = true;

  for (const one of list) {
    if ((await unsavedOf(deps, row, one.place)) === 0) {
      continue;
    }

    const saved = deps.savePlace ? await deps.savePlace(row, one.projectId, one.place).catch(() => false) : false;
    if (!saved && mode === SaveMode.Required) {
      ok = false;
    }
  }

  return ok;
}

async function anyUnsaved(deps: Deps, row: SandboxRow): Promise<boolean> {
  if ((await unsavedOf(deps, row)) > 0) {
    return true;
  }

  for (const one of await neighboursOf(deps, row, NeighbourScope.Active)) {
    if ((await unsavedOf(deps, row, one.place)) > 0) {
      return true;
    }
  }

  return false;
}

async function savedOut(deps: Deps, row: SandboxRow, cause: StopCause): Promise<boolean> {
  const mode = SAVE_MODE[cause];
  if (!deps.saveOut || mode === SaveMode.Skip) {
    return true;
  }

  const ownOk = (await unsavedOf(deps, row)) === 0 || (await deps.saveOut(row)) || mode === SaveMode.Once;
  const othersOk = await saveNeighbours(deps, row, mode);

  return ownOk && othersOk;
}

const MAYBE_CHANGED = 1;

export async function unsavedOf(deps: Deps, row: SandboxRow, place: Place = LEGACY_PLACE): Promise<number> {
  try {
    const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', changesProbe(place)] });

    return Number.parseInt(stdout.trim(), 10) || 0;
  } catch (error) {
    return error instanceof NotRunning ? 0 : MAYBE_CHANGED;
  }
}

type Subject = { row: SandboxRow | null; providerName: string };

export async function noteReconcile(deps: Deps, action: ReconcileAction, { row, providerName }: Subject, reason: string): Promise<void> {
  const log = action === ReconcileAction.StopUnverified ? console.error : console.warn;
  log(JSON.stringify({ event: 'sandbox_reconcile', action, providerName, reason }));

  await deps.store.recordReconcile({ action, providerName, sandboxId: row?.id ?? null, orgId: row?.orgId ?? null, projectId: row?.projectId ?? null, reason }, deps.nowMs());
}

async function confirmedStopped(deps: Deps, name: string, park: Park = Park.Stop): Promise<boolean> {
  for (let attempt = 0; attempt < STOP_ATTEMPTS; attempt++) {
    const asleep = park === Park.Sleep && attempt === 0;
    await (asleep ? deps.provider.sleep(name) : deps.provider.stop(name)).catch(() => undefined);
    const view = await deps.provider.view(name).catch(() => null);
    if (view && QUIET.has(view.state)) {
      return true;
    }
  }

  return false;
}

async function refuseToStop(deps: Deps, row: SandboxRow): Promise<void> {
  await deps.store.move(row.id, statesFrom(SandboxState.Failed), SandboxState.Failed, { failedStage: STAGE_STOP_FAILED });
  await noteReconcile(deps, ReconcileAction.StopUnverified, { row, providerName: row.providerName }, `still running after ${STOP_ATTEMPTS} stops`);
}

async function claimOf(deps: Deps, row: SandboxRow, due: Due | null): Promise<SandboxRow | null> {
  if (due === null) {
    return row;
  }

  const fresh = await deps.store.byProject(row.projectId);

  return fresh && DUE[due](fresh, deps.nowMs()) ? fresh : null;
}

export async function stopSandbox(deps: Deps, row: SandboxRow, cause: StopCause = StopCause.Confirmed, due: Due | null = null): Promise<StopResult> {
  if (deps.saveOut) {
    if (!(await savedOut(deps, row, cause))) {
      return StopResult.Unsaved;
    }
  } else if (DISCARD_OF[cause] === Discard.Refuse && (await anyUnsaved(deps, row))) {
    return StopResult.Unsaved;
  }

  const replaced = BUILDING_STATES.has(row.state) ? await rebuiltFrom(deps, row) : null;
  const claim = await claimOf(deps, row, due);
  if (claim === null) {
    return StopResult.Kept;
  }

  const parked = await deps.store.move(row.id, [...statesFrom(SandboxState.Stopping), SandboxState.Stopping], SandboxState.Stopping, {}, due ? { deadlineAtMs: claim.deadlineAtMs } : undefined);
  if (due && parked === null) {
    return StopResult.Kept;
  }
  const { park, proof } = PARK_OF[cause];
  if (proof === Proof.Take && KEEPS_DISK[row.provider]) {
    const machines = machinesOf(deps);
    await noteClean(machines, row);
    for (const one of await neighboursOf(deps, row, NeighbourScope.All)) {
      await noteClean(machines, one);
    }
  }
  if (!(await confirmedStopped(deps, row.providerName, park))) {
    await refuseToStop(deps, parked ?? row);

    return StopResult.Unverified;
  }

  await (parked ? closeRow(deps, parked) : bookSessions(deps, row));
  if (replaced) {
    await retreatTo(deps, row, replaced, SandboxState.Stopped);
  }

  return StopResult.Stopped;
}

async function readStage(deps: Deps, row: SandboxRow): Promise<string | null> {
  const probe = PROBE_OF[row.state];
  if (!probe) {
    return null;
  }

  try {
    const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', probe] });

    return stdout;
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function readApp(deps: Deps, row: SandboxRow): Promise<AppStatus | null> {
  try {
    const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', appProbe()] });

    return await shown(deps, row.projectId, appOf(stdout));
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function varsOf(deps: Deps, projectId: string): Promise<Record<string, string>> {
  try {
    return await deps.projectEnv(projectId);
  } catch (error) {
    if (error instanceof EnvProblem) {
      return {};
    }
    throw error;
  }
}

export const secretsOf = async (deps: Deps, projectId: string): Promise<string[]> => Object.values(await varsOf(deps, projectId));

export async function envRefusal(deps: Deps, projectId: string): Promise<Opened | null> {
  try {
    await deps.projectEnv(projectId);

    return null;
  } catch (error) {
    if (error instanceof EnvProblem) {
      return { outcome: Outcome.Refused, why: ENV_REFUSAL[error.kind], ...(error.key && { detail: error.key }) };
    }
    throw error;
  }
}

export async function shown(deps: Deps, projectId: string, app: AppStatus | null): Promise<AppStatus | null> {
  if (!app || (!app.reason && !app.output && !app.env.length && !app.named.length)) {
    return app;
  }

  const vars = await varsOf(deps, projectId);
  const secrets = Object.values(vars);
  const lacking = (name: string) => !(name in vars);

  return { ...app, reason: app.reason ? hide(app.reason, secrets) : app.reason, output: hide(app.output, secrets), env: app.env.filter(lacking), named: app.named.filter(lacking) };
}

const readinessOf = (app: AppStatus | null): Readiness => (app?.state === 'down' ? Readiness.NoApp : Readiness.Live);

const overdue = (deps: Deps, row: SandboxRow): boolean => deps.nowMs() - (row.startedAtMs ?? row.createdAtMs) > STUCK_MS;

async function hostMissing(deps: Deps, row: SandboxRow): Promise<boolean> {
  if (!row.shareSessionId || !deps.shares.hostUp) {
    return false;
  }

  return !(await deps.shares.hostUp(row.shareSessionId));
}

const RELAUNCH_MARK = '/vercel/.feega-relaunched';

const relaunchMarkProbe = (): string => `if [ -e ${RELAUNCH_MARK} ]; then echo marked; else touch ${RELAUNCH_MARK}; echo fresh; fi`;

async function relaunched(deps: Deps, row: SandboxRow): Promise<boolean> {
  const share = row.shareSessionId ? await deps.shares.session(row.shareSessionId) : null;
  if (!share || !row.baseSha || (await deps.saved?.get(row.projectId))) {
    return false;
  }

  const mark = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', relaunchMarkProbe()] }).catch(() => null);
  if (mark?.stdout.trim() !== 'fresh') {
    return false;
  }

  await bootstrap(deps, row.providerName, share, { userId: row.createdBy, orgId: row.orgId, project: { id: row.projectId, name: '', repo: row.repo }, sha: row.baseSha, resumeSha: null, appDir: null, restore: null });

  return true;
}

async function stalled(deps: Deps, row: SandboxRow): Promise<boolean> {
  if (deps.nowMs() - (row.startedAtMs ?? row.createdAtMs) <= BOOT_STALL_MS) {
    return false;
  }

  const answer = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', busyProbe()] }).catch(() => null);

  return answer?.stdout.trim() !== 'busy';
}

async function advance(deps: Deps, row: SandboxRow): Promise<SandboxRow> {
  const output = await readStage(deps, row);
  const stage = output === null ? null : stageOf(output);
  const failure = output === null ? null : failureOf(output);
  if (stage === Stage.Failed && failure) {
    const reason = failure.reason ? hide(failure.reason, await secretsOf(deps, row.projectId)) : failure.reason;
    await fail(deps, row, storeFailure({ ...failure, reason }));

    return (await deps.store.byProject(row.projectId)) ?? row;
  }
  if (!READY_STAGES.has(stage) && (await stalled(deps, row))) {
    if (output !== null && stage === null && (await relaunched(deps, row))) {
      return row;
    }

    await fail(deps, row, storeFailure({ stage: FAILED_STAGE_STALLED, reason: STALLED_REASON }));

    return (await deps.store.byProject(row.projectId)) ?? row;
  }
  if (!READY_STAGES.has(stage) && overdue(deps, row)) {
    await fail(deps, row, storeFailure({ stage: FAILED_STAGE_TIMEOUT, reason: `Did not start within ${STUCK_MS / MINUTE_MS} minutes` }));

    return (await deps.store.byProject(row.projectId)) ?? row;
  }
  if (stage === Stage.Starting && row.state === SandboxState.Installing) {
    return (await deps.store.move(row.id, [SandboxState.Installing], SandboxState.Starting)) ?? row;
  }
  if (!READY_STAGES.has(stage) || (await hostMissing(deps, row))) {
    return row;
  }

  const view = await deps.provider.view(row.providerName);
  const moved = await deps.store.move(row.id, [SandboxState.Installing, SandboxState.Starting], SandboxState.Running, { deadlineAtMs: view.deadlineMs ?? row.deadlineAtMs });
  if (moved) {
    await (deps.later ?? atOnce)(() => logTiming(deps, moved));
    await retireOld(deps, moved);
  }

  return moved ?? row;
}

const atOnce = (work: () => Promise<void>): Promise<void> => work();

async function logTiming(deps: Deps, row: SandboxRow): Promise<void> {
  if (row.startedAtMs === null) {
    return;
  }

  const { facts } = await openingProbed(deps, row);
  console.info(JSON.stringify(timingOf({ projectId: row.projectId, startedAtMs: row.startedAtMs, nowMs: deps.nowMs(), marks: facts?.marks ?? {} })));
}

const HELD_SHOWN = 5;

function heldSentence(held: Held[]): string[] {
  if (held.length === 0) {
    return [];
  }

  const names = held.slice(0, HELD_SHOWN).map((file) => file.path).join(', ');
  const more = held.length > HELD_SHOWN ? ` and ${held.length - HELD_SHOWN} more` : '';

  return [`Not saved, only on this machine: ${names}${more}.`];
}

export async function savedSummaryOf(deps: Deps, row: SandboxRow): Promise<SavedSummary | null> {
  const saved = await deps.saved?.get(row.projectId);
  if (!saved) {
    return null;
  }

  const own = isOwnRepo(row.repo);
  const visible = own ? null : saved.visible;

  return {
    linkUrl: visible ? `https://github.com/${row.repo}/tree/${visible.branch}` : null,
    pullUrl: visible?.pullUrl ?? null,
    savedAtMs: saved.autosave.savedAtMs,
    failures: saved.autosave.failures,
    error: saved.lastError,
    copyUntilMs: copyIsNewest(saved) ? null : (saved.copy?.expiresAtMs ?? null),
    hasCopy: Boolean(saved.copy),
    notes: [...(saved.clashes ?? []).map(sentenceOf), ...heldSentence(saved.held)],
    heldFiles: saved.held.map((file) => file.path),
    privateOnly: own || saved.wip === WipPlace.PrivateCopy,
    owner: own ? '' : row.repo.split('/')[0],
    allowUrl: !own && (saved.lastError === NO_WRITE || saved.lastError === NO_WRITE_ASKED) ? ((await deps.installUrl?.(row.orgId, row.repo)) ?? null) : null
  };
}

const SETTLING_APP = 'starting';

async function openingProbed(deps: Deps, row: SandboxRow): Promise<{ facts: OpeningFacts | null; usual: Usual }> {
  try {
    const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', openingProbe()] });

    return { facts: openingFactsOf(stdout), usual: usualOf(stdout) };
  } catch {
    return { facts: null, usual: usualOf('') };
  }
}

async function openingOf(deps: Deps, row: SandboxRow, app: AppStatus | null): Promise<Opening | null> {
  const settling = row.state !== SandboxState.Running || app?.state === SETTLING_APP;
  if (!settling) {
    return null;
  }

  const { facts, usual } = row.state === SandboxState.Creating ? { facts: null, usual: usualOf('') } : await openingProbed(deps, row);

  return buildOpening({ state: row.state, facts, usual, startedAtMs: row.startedAtMs });
}

export async function statusOf(deps: Deps, { projectId }: { projectId: string }): Promise<Status> {
  const first = await deps.store.byProject(projectId);
  if (!first) {
    return { capStopsAtMs: null, stoppedByCap: false, state: null, sid: null, deadlineMs: null, warnInMs: null, failedStage: null, failedReason: null, app: null, readiness: null, creditsOutUntilMs: null, saved: null, opening: null };
  }

  const row = [SandboxState.Creating, SandboxState.Installing, SandboxState.Starting].includes(first.state) ? await advance(deps, first) : first;
  const running = row.state === SandboxState.Running;
  if (running && (await hostMissing(deps, row))) {
    return { capStopsAtMs: null, stoppedByCap: false, state: SandboxState.Starting, sid: row.shareSessionId, deadlineMs: row.deadlineAtMs, warnInMs: null, failedStage: null, failedReason: null, app: null, readiness: null, creditsOutUntilMs: null, saved: null, opening: null };
  }
  if (running && row.shareSessionId) {
    await deps.shares.touch(row.shareSessionId, deps.nowMs());
  }

  const failure = row.state === SandboxState.Failed && row.failedStage ? parseFailure(row.failedStage) : null;
  const earlyCheck = (row.state === SandboxState.Installing || row.state === SandboxState.Starting) && row.shareSessionId !== null;
  const reading = running || earlyCheck ? readApp(deps, row) : Promise.resolve(null);
  const [app, opening] = await Promise.all([reading, running ? reading.then((found) => openingOf(deps, row, found)) : openingOf(deps, row, null)]);

  return { capStopsAtMs: SERVING_STATES.includes(row.state) ? row.capStopAtMs : null, stoppedByCap: row.state === SandboxState.Stopped && row.capStopAtMs !== null, opening, state: row.state, sid: row.shareSessionId, deadlineMs: row.deadlineAtMs, warnInMs: running ? warningIn(row.deadlineAtMs, deps.nowMs()) : null, failedStage: failure?.stage ?? null, failedReason: failure?.reason || null, app, readiness: running ? readinessOf(app) : null, creditsOutUntilMs: row.creditsOutAtMs === null ? null : row.creditsOutAtMs + CREDITS_GRACE_MS, saved: running ? await savedSummaryOf(deps, row) : null };
}

export async function activity(deps: Deps, { projectId, userId }: { projectId: string; userId: string }): Promise<{ extended: boolean }> {
  const row = await deps.store.byProject(projectId);
  if (!row) {
    return { extended: false };
  }

  const nowMs = deps.nowMs();
  const lease = leaseOf({ state: row.state, deadlineMs: row.deadlineAtMs, startedAtMs: row.startedAtMs }, nowMs);
  if (lease.move !== LeaseMove.Extend) {
    return { extended: false };
  }

  const share = row.shareSessionId ? await deps.shares.session(row.shareSessionId) : null;
  if (share?.ended) {
    return { extended: false };
  }

  const won = await deps.store.extend(row.id, { readMs: row.deadlineAtMs as number, nextMs: lease.deadlineMs, by: userId, atMs: nowMs });
  if (!won) {
    return { extended: false };
  }

  try {
    const view = await deps.provider.extend(row.providerName, lease.byMs);
    await deps.store.move(row.id, [SandboxState.Running], SandboxState.Running, { deadlineAtMs: view.deadlineMs ?? lease.deadlineMs });
  } catch (error) {
    if (!(error instanceof NotRunning)) {
      throw error;
    }
    await closeRow(deps, won);

    return { extended: false };
  }

  if (row.shareSessionId) {
    await deps.shares.touch(row.shareSessionId, nowMs);
  }

  return { extended: true };
}
