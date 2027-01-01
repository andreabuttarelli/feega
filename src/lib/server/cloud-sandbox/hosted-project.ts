import { MINUTE_MS } from '$lib/machine-rates';
import { hide } from '../cloud-env/redact';
import { Denial } from './abuse';
import {
  Stage,
  appHintOf,
  appOf,
  appProbe,
  changesProbe,
  failureOf,
  filesGuard,
  hostRestart,
  parseFailure,
  stageOf,
  stageProbe,
  storeFailure,
  wakeProbe,
  type AppStatus
} from './bootstrap';
import { availabilityOf, Availability } from './config';
import type { Run } from './collect';
import { deliverCredential } from './credential-delivery';
import { Disk, takeDisk } from './disk-take';
import { warningIn } from './lease';
import { CREDITS_GRACE_MS, STUCK_MS } from './limits';
import type { SandboxRow, SandboxStore } from './ledger-db';
import { setAside } from './machine-private';
import type { MachineProjectRow, MachineProjects } from './machine-projects';
import { EMPTY_TREE, isOwnRepo, ownRepoOf } from './own-files';
import { makeRoot, pathsOf, placeOf, type Place } from './places';
import { NotRunning, RunState } from './provider';
import { ReconcileAction } from './reconcile';
import {
  Outcome,
  Readiness,
  Refusal,
  StopCause,
  StopResult,
  activity,
  bootstrap,
  closeShare,
  cloudFull,
  envOf,
  envRefusal,
  headroom,
  noteReconcile,
  openSandbox,
  personalIdsOf,
  refused,
  savedSummaryOf,
  secretsOf,
  sharedFor,
  shown,
  startingFrom,
  statusOf,
  type Deps,
  type OpenInput,
  type Opened,
  type SharedSession,
  type Status
} from './service';
import { SandboxState, isLive } from './states';

const ONE_MACHINE_ENV = 'CLOUD_ONE_MACHINE';
const SWITCH_ON = '1';
const PERSONAL_NAME = 'Personal space';
const FAILED_STAGE_CREATE = 'create';
const FAILED_STAGE_TIMEOUT = 'timeout';
const FAILED_STAGE_STOP = 'stop';
const UNREADABLE_REASON = 'Could not read the files';
const INCOMPLETE_REASON = 'Incomplete files on disk';
const NO_COMMIT_REASON = 'No commit';
const START_TIMEOUT_REASON = `Did not start within ${STUCK_MS / MINUTE_MS} minutes`;
const SAFE_REASONS: ReadonlySet<string> = new Set([UNREADABLE_REASON, INCOMPLETE_REASON, NO_COMMIT_REASON, START_TIMEOUT_REASON]);
const STOP_RETRY_MS = 2 * MINUTE_MS;
const STILL_RUNNING_REASON = 'Did not stop';
const STOP_WAIT_HALF_SECONDS = 20;
const KILL_WAIT_QUARTER_SECONDS = 4;

const BUILDING_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting]);
const SERVING_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);
const EVICTABLE_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);
export const ACTIVE_STATES: ReadonlySet<SandboxState> = new Set([
  SandboxState.Creating,
  SandboxState.Installing,
  SandboxState.Starting,
  SandboxState.Running,
  SandboxState.Warning,
  SandboxState.Stopping
]);
const REOPEN_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Stopped, SandboxState.Failed, SandboxState.Deleted]);
const STOPPED_MACHINE_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Stopped, SandboxState.Stopping, SandboxState.Deleted]);
const READY_STAGES: ReadonlySet<Stage | null> = new Set([Stage.Ready, Stage.ReadyNoApp]);

export enum DiskState {
  Complete = 'complete',
  Empty = 'empty',
  Incomplete = 'incomplete',
  Unreadable = 'unreadable'
}

export type SavePlace = (row: SandboxRow, projectId: string, place: Place) => Promise<boolean>;

export type HostedDeps = Deps & {
  machineProjects: MachineProjects;
  alone: (orgId: string) => Promise<boolean>;
  personalSpace: (orgId: string, userId: string) => Promise<string>;
  savePlace?: SavePlace;
};

export type HostCheck = {
  env: Record<string, string | undefined>;
  store: SandboxStore;
  projectId: string;
  orgId: string;
  personalOf?: string | null;
  alone: (orgId: string) => Promise<boolean>;
  userId?: string;
  machineProjects?: MachineProjects;
};

export type HostedStatusInput = {
  personalId: string;
  project: { id: string; name: string; repo: string };
  userId: string;
  orgId: string;
  sha: string | null;
};

export const oneMachineOn = (env: Record<string, string | undefined>): boolean => env[ONE_MACHINE_ENV] === SWITCH_ON;

async function listedForUser(check: HostCheck): Promise<boolean> {
  if (!check.userId || !check.machineProjects) {
    return false;
  }

  const rows = await check.machineProjects.byProject(check.projectId);
  for (const row of rows) {
    if (row.createdBy !== check.userId || row.state === SandboxState.Deleted) {
      continue;
    }
    const machine = await check.store.byId(row.sandboxId);
    if (machine && machine.state !== SandboxState.Deleted) {
      return true;
    }
  }

  return false;
}

export async function canHost(check: HostCheck): Promise<boolean> {
  if (!oneMachineOn(check.env) || check.personalOf) {
    return false;
  }
  if (await check.store.byProject(check.projectId)) {
    return false;
  }

  return check.alone(check.orgId);
}

export async function isHosted(check: HostCheck): Promise<boolean> {
  if (check.personalOf) {
    return false;
  }
  if (await check.store.byProject(check.projectId)) {
    return false;
  }
  if (await listedForUser(check)) {
    return true;
  }

  return oneMachineOn(check.env) && check.alone(check.orgId);
}

const emptyStatus = (state: SandboxState | null = null, sid: string | null = null): Status => ({
  capStopsAtMs: null,
  stoppedByCap: false,
  saved: null,
  state,
  sid,
  deadlineMs: null,
  warnInMs: null,
  failedStage: null,
  failedReason: null,
  app: null,
  readiness: null,
  creditsOutUntilMs: null,
  opening: null
});

const readinessOf = (app: AppStatus | null): Readiness => (app?.state === 'down' ? Readiness.NoApp : Readiness.Live);

const ACTIVE_STARTS: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting]);

const WAKEABLE_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Installing, SandboxState.Starting, SandboxState.Running]);

const needsWake = (machine: SandboxRow, proj: MachineProjectRow): boolean =>
  WAKEABLE_STATES.has(proj.state) &&
  machine.state === SandboxState.Running &&
  machine.startedAtMs !== null &&
  proj.startedAtMs !== null &&
  machine.startedAtMs > proj.startedAtMs;

export const diskStateProbe = (place: Place): string => {
  const p = pathsOf(place);

  return [
    `if ${filesGuard(place)}; then echo ${DiskState.Complete}; exit 0; fi`,
    `if [ -d ${p.app} ] && [ -n "$(ls -A ${p.app} 2>/dev/null)" ]; then echo ${DiskState.Incomplete}; else echo ${DiskState.Empty}; fi`
  ].join('\n');
};

export const stopHostScript = (place: Place): string => {
  const p = pathsOf(place);

  return [
    'command -v ps > /dev/null || exit 1',
    'alive() { case "$(ps -o stat= -p "$1" 2>/dev/null)" in ""|Z*) return 1 ;; esac; }',
    `if [ -f ${p.pid} ]; then`,
    `  pid=$(cat ${p.pid} 2>/dev/null || true)`,
    '  case "$pid" in',
    `    ""|*[!0-9]*) rm -f ${p.pid} ;;`,
    '    *)',
    '      if alive "$pid"; then',
    '        cmd=$(ps -o command= -p "$pid" 2>/dev/null || true)',
    `        case "$cmd" in *"${p.app}"*)`,
    '          kill "$pid" 2>/dev/null || true',
    `          for i in $(seq 1 ${STOP_WAIT_HALF_SECONDS}); do alive "$pid" || break; sleep 0.5; done`,
    '          if alive "$pid"; then kill -9 "$pid" 2>/dev/null || true; fi',
    `          for i in $(seq 1 ${KILL_WAIT_QUARTER_SECONDS}); do alive "$pid" || break; sleep 0.25; done`,
    '          if alive "$pid"; then exit 1; fi',
    '          ;;',
    '        esac',
    '      fi',
    `      rm -f ${p.pid}`,
    '      ;;',
    '  esac',
    'fi'
  ].join('\n');
};

function personalInput(personalId: string, input: OpenInput): OpenInput {
  return {
    ...input,
    project: { id: personalId, name: PERSONAL_NAME, repo: ownRepoOf(personalId) },
    sha: EMPTY_TREE,
    githubToken: null,
    appDir: null,
    personalOf: input.userId
  };
}

function openInputOf(proj: MachineProjectRow, input: HostedStatusInput): OpenInput {
  return {
    userId: input.userId,
    orgId: input.orgId,
    project: input.project,
    sha: proj.headSha ?? proj.baseSha ?? input.sha,
    githubToken: null,
    account: { emailConfirmed: true, createdAtMs: 0 },
    allowance: { concurrentPerUser: 0, concurrentPerOrg: 0, dailyHoursPerUser: 0, skipsAccountAge: true, onCloudPlan: true },
    appDir: proj.appDir
  };
}

async function shareUsable(deps: HostedDeps, sid: string | null, nowMs: number): Promise<SharedSession | null> {
  if (!sid) {
    return null;
  }

  const current = await deps.shares.session(sid);
  if (!current || current.ended || current.expiresAtMs <= nowMs) {
    return null;
  }
  if ((await deps.shares.closed?.(sid)) === true) {
    return null;
  }

  return current;
}

const byActivity = (a: MachineProjectRow, b: MachineProjectRow): number =>
  (a.lastActivityAtMs ?? a.startedAtMs ?? a.createdAtMs) - (b.lastActivityAtMs ?? b.startedAtMs ?? b.createdAtMs);

const byClaimOrder = (a: MachineProjectRow, b: MachineProjectRow): number =>
  a.createdAtMs - b.createdAtMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

async function hostedRoom(deps: HostedDeps, input: OpenInput, personalId: string): Promise<number> {
  const live = await deps.store.live();
  const personal = await personalIdsOf(deps, live);
  const dedicated = live.filter(
    (row) => row.createdBy === input.userId && row.projectId !== personalId && !personal.has(row.projectId)
  ).length;

  return Math.max(0, input.allowance.concurrentPerUser - dedicated);
}

async function evictOldest(deps: HostedDeps, machine: SandboxRow, projectId: string, room: number): Promise<Opened | null> {
  if (room <= 0) {
    return refused(Denial.LimitConcurrent);
  }

  const list = await deps.machineProjects.list(machine.id);
  const active = list.filter((item) => item.projectId !== projectId && ACTIVE_STATES.has(item.state));
  const toStop = active.length - (room - 1);
  if (toStop <= 0) {
    return null;
  }

  const evictable = active.filter((item) => EVICTABLE_STATES.has(item.state)).sort(byActivity);
  if (evictable.length < toStop) {
    return refused(Refusal.NoMachines);
  }

  for (const oldest of evictable.slice(0, toStop)) {
    const stopped = await stopHosted(deps, machine, oldest, StopCause.Swap);
    if (stopped === StopResult.Unsaved) {
      return refused(Refusal.UnsavedChanges, undefined, oldest.projectId);
    }
    if (stopped !== StopResult.Stopped) {
      return refused(Refusal.NotReady);
    }
  }

  return null;
}

async function checkTarget(deps: HostedDeps, input: OpenInput): Promise<Opened | null> {
  const availability = availabilityOf(input.orgId, deps.env);
  if (availability === Availability.NotAllowed) {
    return refused(Refusal.NotAllowed);
  }
  if (availability === Availability.Killed) {
    return refused(Refusal.Killed);
  }
  if (availability === Availability.Unconfigured) {
    return refused(Refusal.Unconfigured);
  }
  if (!input.sha && !isOwnRepo(input.project.repo)) {
    return refused(Refusal.NoCommit);
  }

  const envError = await envRefusal(deps, input.project.id);
  if (envError) {
    return envError;
  }
  if (await cloudFull(deps)) {
    return refused(Refusal.CloudFull);
  }

  const hit = await headroom(deps, input.orgId);
  if (hit) {
    return refused(hit === 'daily' ? Refusal.CapDaily : Refusal.CapMonthly);
  }

  return null;
}

async function readDisk(deps: HostedDeps, machine: SandboxRow, place: Place): Promise<DiskState> {
  try {
    const res = await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', diskStateProbe(place)] });
    if (res.exitCode !== 0) {
      return DiskState.Unreadable;
    }
    const raw = res.stdout.trim();
    if (raw === DiskState.Complete || raw === DiskState.Empty || raw === DiskState.Incomplete) {
      return raw;
    }

    return DiskState.Unreadable;
  } catch {
    return DiskState.Unreadable;
  }
}

async function stopPlaceRun(deps: HostedDeps, machine: SandboxRow, place: Place, sid: string | null): Promise<void> {
  try {
    const { exitCode } = await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', stopHostScript(place)] });
    if (exitCode !== 0) {
      throw new Error(STILL_RUNNING_REASON);
    }
  } catch (error) {
    if (!(error instanceof NotRunning)) {
      throw error;
    }
  }
  if (sid) {
    await deps.shares.close(sid, deps.nowMs()).catch(() => undefined);
  }
}

type BringArgs = {
  deps: HostedDeps;
  machine: SandboxRow;
  proj: MachineProjectRow;
  input: HostedStatusInput;
  fromState: SandboxState;
  nextState: SandboxState;
};

async function failProject(deps: HostedDeps, proj: MachineProjectRow, fromState: SandboxState, stage: string, reason: string): Promise<MachineProjectRow> {
  const secrets = await secretsOf(deps, proj.projectId).catch(() => null);
  const safe = secrets ? hide(reason, secrets) : SAFE_REASONS.has(reason) ? reason : '';
  const failed = await deps.machineProjects.move(proj.id, fromState, {
    state: SandboxState.Failed,
    failedStage: storeFailure({ stage, reason: safe }),
    stoppedAtMs: deps.nowMs()
  });

  return failed ?? proj;
}

async function leftAlone({ deps, machine, proj }: BringArgs, unused: SharedSession | null): Promise<MachineProjectRow> {
  if (unused) {
    await closeShare(deps, unused);
  }

  return (await deps.machineProjects.find(machine.id, proj.projectId)) ?? proj;
}

async function restartFromDisk(args: BringArgs, claimed: MachineProjectRow, place: Place): Promise<MachineProjectRow> {
  const { deps, machine, proj, input, nextState } = args;
  const nowMs = deps.nowMs();
  const reusable = await shareUsable(deps, proj.shareSessionId, nowMs);
  const share = reusable ?? (await sharedFor(deps, { userId: input.userId, orgId: input.orgId, project: input.project, spaceId: machine.projectId }));

  let reached = nextState;
  try {
    const env = await envOf(deps, share, { userId: input.userId, orgId: input.orgId, projectId: input.project.id, spaceId: machine.projectId });
    const moved = await deps.machineProjects.move(claimed.id, nextState, {
      state: SandboxState.Starting,
      startedAtMs: nowMs,
      shareSessionId: share.sid,
      lastActivityAtMs: nowMs
    });
    if (!moved) {
      return await leftAlone(args, reusable ? null : share);
    }

    reached = SandboxState.Starting;
    await deliverCredential(deps, machine, { projectId: input.project.id, place });
    const script = `rm -f ${pathsOf(place).stage}\n${stopHostScript(place)}\n${hostRestart(claimed.appDir, appHintOf(input.project.name), place)}`;
    await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', script], env, detached: true });

    return moved;
  } catch (error) {
    if (!reusable) {
      await closeShare(deps, share);
    }
    const reason = error instanceof Error ? error.message : String(error);

    return failProject(deps, claimed, reached, FAILED_STAGE_CREATE, reason);
  }
}

async function bootFromSource(args: BringArgs, claimed: MachineProjectRow, place: Place): Promise<MachineProjectRow> {
  const { deps, machine, input, nextState } = args;
  const openInput = openInputOf(claimed, input);
  if (!openInput.sha && !isOwnRepo(input.project.repo)) {
    return failProject(deps, claimed, nextState, FAILED_STAGE_CREATE, NO_COMMIT_REASON);
  }

  let starting;
  try {
    starting = await startingFrom(deps, openInput);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);

    return failProject(deps, claimed, nextState, FAILED_STAGE_CREATE, reason);
  }

  const nowMs = deps.nowMs();
  const share = await sharedFor(deps, { userId: input.userId, orgId: input.orgId, project: input.project, spaceId: machine.projectId });
  try {
    const withShare = await deps.machineProjects.move(claimed.id, nextState, {
      state: SandboxState.Installing,
      shareSessionId: share.sid,
      baseSha: starting.sha ?? openInput.sha,
      startedAtMs: nowMs,
      lastActivityAtMs: nowMs
    });
    if (!withShare) {
      return await leftAlone(args, share);
    }
    if (deps.credential) {
      const mkdirs = makeRoot(place);
      if (mkdirs.length > 0) {
        await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', mkdirs.join('\n')] });
      }
      await deliverCredential(deps, machine, { projectId: input.project.id, place });
    }
    await bootstrap(deps, machine.providerName, share, { ...starting, spaceId: machine.projectId }, false, place);

    return withShare;
  } catch (error) {
    await closeShare(deps, share);
    const reason = error instanceof Error ? error.message : String(error);

    return failProject(deps, claimed, SandboxState.Installing, FAILED_STAGE_CREATE, reason);
  }
}

async function bringUp(args: BringArgs): Promise<MachineProjectRow> {
  const { deps, proj } = args;
  const brought = await claimAndStart(args);
  const kept = brought.shareSessionId === proj.shareSessionId && brought.state !== SandboxState.Failed;
  if (proj.shareSessionId && !kept) {
    await deps.shares.close(proj.shareSessionId, deps.nowMs()).catch(() => undefined);
  }

  return brought;
}

async function claimAndStart(args: BringArgs): Promise<MachineProjectRow> {
  const { deps, machine, proj, fromState, nextState } = args;
  const nowMs = deps.nowMs();
  const claimed = await deps.machineProjects.move(proj.id, fromState, {
    state: nextState,
    startedAtMs: nowMs,
    shareSessionId: null,
    lastActivityAtMs: nowMs
  });
  if (!claimed) {
    return { ...((await deps.machineProjects.find(machine.id, proj.projectId)) ?? proj), shareSessionId: proj.shareSessionId };
  }

  const place = placeOf(proj.projectId, claimed.port);
  const disk = await readDisk(deps, machine, place);
  if (disk === DiskState.Unreadable && ACTIVE_STARTS.has(fromState) && nowMs - (machine.startedAtMs ?? nowMs) > STUCK_MS) {
    return failProject(deps, claimed, nextState, FAILED_STAGE_TIMEOUT, UNREADABLE_REASON);
  }
  if (disk === DiskState.Unreadable) {
    const reverted = await deps.machineProjects.move(claimed.id, nextState, {
      state: fromState,
      startedAtMs: proj.startedAtMs,
      shareSessionId: proj.shareSessionId,
      lastActivityAtMs: proj.lastActivityAtMs
    });

    return reverted ?? proj;
  }
  if (disk === DiskState.Incomplete) {
    try {
      await stopPlaceRun(deps, machine, place, null);
      await setAside(runOf(deps, machine), place);
    } catch {
      return failProject(deps, claimed, nextState, FAILED_STAGE_CREATE, INCOMPLETE_REASON);
    }
  }
  if (disk === DiskState.Complete) {
    return restartFromDisk(args, claimed, place);
  }

  return bootFromSource(args, claimed, place);
}

export async function openHosted(deps: HostedDeps, input: OpenInput): Promise<Opened> {
  const targetRefusal = await checkTarget(deps, input);
  if (targetRefusal) {
    return targetRefusal;
  }

  const personalId = await deps.personalSpace(input.orgId, input.userId);
  const roomFirst = await hostedRoom(deps, input, personalId);
  if (roomFirst <= 0) {
    const currentMachine = await deps.store.byProject(personalId);
    const currentRow = currentMachine ? await deps.machineProjects.find(currentMachine.id, input.project.id) : null;
    if (!currentRow || !ACTIVE_STATES.has(currentRow.state)) {
      return refused(Denial.LimitConcurrent);
    }
  }

  const opened = await openSandbox(deps, personalInput(personalId, input));
  if (opened.outcome === Outcome.Refused) {
    return opened;
  }

  const machine = await deps.store.byProject(personalId);
  if (!machine) {
    return refused(Refusal.NotReady);
  }

  const nowMs = deps.nowMs();
  const found = await deps.machineProjects.find(machine.id, input.project.id);
  const existing = found && (await unstuck(deps, machine, found));
  if (existing?.state === SandboxState.Stopping) {
    return { outcome: Outcome.Busy, sid: existing.shareSessionId, state: existing.state };
  }
  if (existing && SERVING_STATES.has(existing.state)) {
    const awake = SERVING_STATES.has(machine.state) && !needsWake(machine, existing);
    const usable = awake ? await shareUsable(deps, existing.shareSessionId, nowMs) : null;
    if (usable) {
      await deps.shares.touch(usable.sid, nowMs);
      const roomNow = await hostedRoom(deps, input, personalId);
      await evictOldest(deps, machine, input.project.id, roomNow).catch(() => null);

      return { outcome: Outcome.Running, sid: usable.sid, state: existing.state };
    }
    if (machine.state === SandboxState.Running) {
      const updated = await bringUp({
        deps,
        machine,
        proj: input.sha ? ((await deps.machineProjects.move(existing.id, existing.state, { headSha: input.sha })) ?? existing) : existing,
        input: { personalId, project: input.project, userId: input.userId, orgId: input.orgId, sha: input.sha },
        fromState: existing.state,
        nextState: SandboxState.Starting
      });

      return { outcome: Outcome.Started, sid: updated.shareSessionId, state: updated.state };
    }

    return { outcome: Outcome.Started, sid: null, state: existing.state };
  }
  if (existing && ACTIVE_STATES.has(existing.state)) {
    return { outcome: Outcome.Started, sid: existing.shareSessionId, state: existing.state };
  }

  const roomBefore = await hostedRoom(deps, input, personalId);
  const evicted = await evictOldest(deps, machine, input.project.id, roomBefore);
  if (evicted) {
    return evicted;
  }

  const claimed = await deps.machineProjects.claim(machine.id, input.project.id, input.orgId, input.userId);
  if (!claimed) {
    return refused(Refusal.NoMachines);
  }

  const patch = {
    state: SandboxState.Creating,
    failedStage: null,
    headSha: input.sha,
    baseSha: claimed.baseSha ?? input.sha,
    appDir: input.appDir ?? null,
    startedAtMs: null,
    stoppedAtMs: null,
    shareSessionId: null,
    lastActivityAtMs: nowMs
  };
  const updated = REOPEN_STATES.has(claimed.state)
    ? ((await deps.machineProjects.move(claimed.id, claimed.state, patch)) ?? claimed)
    : ((await deps.machineProjects.move(claimed.id, SandboxState.Creating, patch)) ?? claimed);

  const room = await hostedRoom(deps, input, personalId);
  if (room <= 0) {
    await deps.machineProjects.move(updated.id, updated.state, { state: SandboxState.Stopped, stoppedAtMs: nowMs });

    return refused(Denial.LimitConcurrent);
  }
  const all = await deps.machineProjects.list(machine.id);
  const active = all.filter((row) => ACTIVE_STATES.has(row.state)).sort(byClaimOrder);
  if (active.length > room && active.findIndex((row) => row.id === updated.id) >= room) {
    await deps.machineProjects.move(updated.id, updated.state, { state: SandboxState.Stopped, stoppedAtMs: nowMs });

    return refused(Refusal.NoMachines);
  }
  const stillHostable = await canHost({ env: deps.env, store: deps.store, projectId: input.project.id, orgId: input.orgId, personalOf: input.personalOf, alone: deps.alone });
  if (!stillHostable) {
    await deps.machineProjects.move(updated.id, updated.state, { state: SandboxState.Deleted, stoppedAtMs: nowMs, shareSessionId: null });

    return refused(Refusal.NotReady);
  }

  return { outcome: Outcome.Started, sid: updated.shareSessionId, state: updated.state };
}

async function readPlaceStage(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow, place: Place): Promise<string | null> {
  const probe = proj.state === SandboxState.Starting ? wakeProbe(place) : stageProbe(place);
  try {
    const { stdout } = await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', probe] });

    return stdout;
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function readPlaceApp(deps: HostedDeps, machine: SandboxRow, projectId: string, place: Place): Promise<AppStatus | null> {
  try {
    const { stdout } = await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', appProbe(place)] });

    return await shown(deps, projectId, appOf(stdout));
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function advanceHosted(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow): Promise<MachineProjectRow> {
  const place = placeOf(proj.projectId, proj.port);
  const launched = proj.shareSessionId !== null;
  const output = launched ? await readPlaceStage(deps, machine, proj, place) : null;
  const stage = output === null ? null : stageOf(output);
  const failure = output === null ? null : failureOf(output);
  if (stage === Stage.Failed && failure) {
    await stopPlaceRun(deps, machine, place, proj.shareSessionId).catch(() => undefined);

    return failProject(deps, proj, proj.state, failure.stage, failure.reason);
  }

  const overdue = deps.nowMs() - (proj.startedAtMs ?? proj.createdAtMs) > STUCK_MS;
  if (!READY_STAGES.has(stage) && overdue) {
    await stopPlaceRun(deps, machine, place, proj.shareSessionId).catch(() => undefined);

    return failProject(deps, proj, proj.state, FAILED_STAGE_TIMEOUT, START_TIMEOUT_REASON);
  }

  if (stage === Stage.Starting && proj.state === SandboxState.Installing) {
    return (await deps.machineProjects.move(proj.id, SandboxState.Installing, { state: SandboxState.Starting })) ?? proj;
  }
  if (!READY_STAGES.has(stage)) {
    return proj;
  }

  const moved = await deps.machineProjects.move(proj.id, proj.state, {
    state: SandboxState.Running,
    startedAtMs: machine.startedAtMs ?? deps.nowMs(),
    lastActivityAtMs: deps.nowMs()
  });

  return moved ?? proj;
}

export async function statusHosted(deps: HostedDeps, input: HostedStatusInput): Promise<Status> {
  let machine = await deps.store.byProject(input.personalId);
  if (!machine) {
    return emptyStatus();
  }

  let proj = await deps.machineProjects.find(machine.id, input.project.id);
  if (!proj) {
    return emptyStatus();
  }

  if (BUILDING_STATES.has(machine.state)) {
    await statusOf(deps, { projectId: input.personalId });
    machine = await deps.store.byProject(input.personalId);
    if (!machine) {
      return emptyStatus();
    }
    if (BUILDING_STATES.has(machine.state)) {
      return emptyStatus(machine.state, proj.shareSessionId);
    }
  }

  if (machine.state === SandboxState.Failed) {
    const failure = machine.failedStage ? parseFailure(machine.failedStage) : null;

    return { ...emptyStatus(SandboxState.Failed, proj.shareSessionId), failedStage: failure?.stage ?? null, failedReason: failure?.reason || null };
  }
  if (STOPPED_MACHINE_STATES.has(machine.state)) {
    return emptyStatus(machine.state, null);
  }

  proj = await unstuck(deps, machine, proj);
  if (machine.state === SandboxState.Running && proj.state === SandboxState.Creating) {
    proj = await bringUp({ deps, machine, proj, input, fromState: SandboxState.Creating, nextState: SandboxState.Installing });
  } else if (needsWake(machine, proj)) {
    proj = await bringUp({ deps, machine, proj, input, fromState: proj.state, nextState: proj.state === SandboxState.Starting ? SandboxState.Installing : SandboxState.Starting });
  } else if (machine.state === SandboxState.Running && (proj.state === SandboxState.Installing || proj.state === SandboxState.Starting)) {
    proj = await advanceHosted(deps, machine, proj);
  }

  const running = proj.state === SandboxState.Running;
  if (running) {
    const usable = await shareUsable(deps, proj.shareSessionId, deps.nowMs());
    if (usable) {
      await deps.shares.touch(usable.sid, deps.nowMs());
    } else if (machine.state === SandboxState.Running) {
      proj = await bringUp({ deps, machine, proj, input, fromState: proj.state, nextState: SandboxState.Starting });
    }
  }

  const isRunningNow = proj.state === SandboxState.Running;
  const place = placeOf(proj.projectId, proj.port);
  const earlyCheck = (proj.state === SandboxState.Installing || proj.state === SandboxState.Starting) && proj.shareSessionId !== null;
  const app = SERVING_STATES.has(machine.state) && (isRunningNow || earlyCheck) ? await readPlaceApp(deps, machine, proj.projectId, place) : null;
  const failure = proj.state === SandboxState.Failed && proj.failedStage ? parseFailure(proj.failedStage) : null;
  const saved = isRunningNow ? await savedSummaryOf(deps, { ...machine, projectId: proj.projectId, repo: input.project.repo }) : null;

  return {
    capStopsAtMs: null,
    stoppedByCap: false,
    saved,
    state: proj.state,
    sid: proj.shareSessionId,
    deadlineMs: machine.deadlineAtMs,
    warnInMs: isRunningNow ? warningIn(machine.deadlineAtMs, deps.nowMs()) : null,
    failedStage: failure?.stage ?? null,
    failedReason: failure?.reason || null,
    app,
    readiness: isRunningNow ? readinessOf(app) : null,
    creditsOutUntilMs: machine.creditsOutAtMs === null ? null : machine.creditsOutAtMs + CREDITS_GRACE_MS,
    opening: null
  };
}

export async function activityHosted(deps: HostedDeps, input: { personalId: string; projectId: string; userId: string }): Promise<{ extended: boolean }> {
  const machine = await deps.store.byProject(input.personalId);
  if (!machine) {
    return { extended: false };
  }

  const proj = await deps.machineProjects.find(machine.id, input.projectId);
  if (proj) {
    const nowMs = deps.nowMs();
    await deps.machineProjects.move(proj.id, proj.state, { lastActivityAtMs: nowMs });
    if (proj.shareSessionId) {
      await deps.shares.touch(proj.shareSessionId, nowMs);
    }
  }

  return activity(deps, { projectId: input.personalId, userId: input.userId });
}

async function placeSaved(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow, place: Place): Promise<boolean> {
  if (deps.savePlace) {
    return deps.savePlace(machine, proj.projectId, place);
  }

  try {
    const { exitCode, stdout } = await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', changesProbe(place)] });

    return exitCode === 0 && stdout.trim() === '0';
  } catch {
    return false;
  }
}

const runOf = (deps: Deps, machine: SandboxRow): Run =>
  async (script) => (await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;

export async function stopHosted(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow, cause: StopCause = StopCause.User): Promise<StopResult> {
  const place = placeOf(proj.projectId, proj.port);
  const saveNeeded = cause !== StopCause.Confirmed && proj.baseSha !== null;
  if (saveNeeded && !(await placeSaved(deps, machine, proj, place))) {
    return StopResult.Unsaved;
  }

  const stopping = await deps.machineProjects.move(proj.id, proj.state, { state: SandboxState.Stopping, stoppedAtMs: deps.nowMs() });

  return stopping ? finishStop(deps, machine, stopping) : StopResult.Unverified;
}

const dropHosted = (projects: MachineProjects, id: string, from: SandboxState, nowMs: number): Promise<MachineProjectRow | null> =>
  projects.move(id, from, { state: SandboxState.Deleted, stoppedAtMs: nowMs, shareSessionId: null });

async function closeProjectShare(deps: Deps, sid: string | null): Promise<void> {
  if (sid) {
    await deps.shares.close(sid, deps.nowMs()).catch(() => undefined);
  }
}

async function clearStoppedRow(deps: Deps, machine: SandboxRow, proj: MachineProjectRow): Promise<Opened | null> {
  const view = await deps.provider.view(machine.providerName);
  if (view.state === RunState.Missing) {
    await closeProjectShare(deps, proj.shareSessionId);
    await noteReconcile(deps, ReconcileAction.Close, { row: machine, providerName: machine.providerName }, `hosted project ${proj.projectId} cleared because machine is missing`);

    return null;
  }
  if (proj.baseSha === null) {
    await closeProjectShare(deps, proj.shareSessionId);

    return null;
  }

  const repo = (await deps.repoOf?.(proj.projectId)) ?? ownRepoOf(proj.projectId);
  const place = placeOf(proj.projectId, proj.port);
  const machines = { provider: deps.provider, saved: deps.saved, copies: deps.copies, nowMs: deps.nowMs, github: deps.github ?? (async () => null) };
  let asideFailed = false;
  const taken = await takeDisk(
    machines,
    { row: machine, projectId: proj.projectId, repo, baseSha: proj.baseSha, place },
    {
      inUse: async () => {
        const fresh = await deps.store.byId(machine.id);

        return fresh !== null && isLive(fresh.state);
      },
      afterStored: async (run) => {
        try {
          await setAside(run, place);
        } catch {
          asideFailed = true;
          throw new Error('set aside failed');
        }
      }
    }
  );
  if (asideFailed) {
    return refused(Refusal.NotReady);
  }
  if (taken.disk !== Disk.Stored) {
    return refused(Refusal.UnsavedChanges, null, proj.projectId);
  }

  await closeProjectShare(deps, proj.shareSessionId);

  return null;
}

export async function clearHosted(deps: Deps, projectId: string): Promise<Opened | null> {
  if (!deps.machineProjects) {
    return null;
  }

  const rows = (await deps.machineProjects.byProject(projectId)).filter((row) => row.state !== SandboxState.Deleted);
  if (rows.length === 0) {
    return null;
  }

  const live = await deps.store.live();
  const liveById = new Map(live.map((row) => [row.id, row]));

  for (const proj of rows) {
    const machine = liveById.get(proj.sandboxId);
    if (ACTIVE_STATES.has(proj.state) && machine) {
      const stopped = await stopHosted(deps as HostedDeps, machine, proj, StopCause.Swap);
      if (stopped === StopResult.Unsaved) {
        return refused(Refusal.UnsavedChanges, null, proj.projectId);
      }
      if (stopped !== StopResult.Stopped) {
        return refused(Refusal.NotReady);
      }
      if (proj.baseSha !== null) {
        try {
          await setAside(runOf(deps, machine), placeOf(proj.projectId, proj.port));
        } catch {
          return refused(Refusal.NotReady);
        }
      }
      if (!(await dropHosted(deps.machineProjects, proj.id, SandboxState.Stopped, deps.nowMs()))) {
        return refused(Refusal.NotReady);
      }
      continue;
    }
    if (proj.state === SandboxState.Failed && machine && SERVING_STATES.has(machine.state)) {
      const place = placeOf(proj.projectId, proj.port);
      if (proj.baseSha !== null && !(await placeSaved(deps as HostedDeps, machine, proj, place))) {
        return refused(Refusal.UnsavedChanges, null, proj.projectId);
      }
      try {
        await stopPlaceRun(deps as HostedDeps, machine, place, proj.shareSessionId);
      } catch {
        return refused(Refusal.NotReady);
      }
      if (proj.baseSha !== null) {
        try {
          await setAside(runOf(deps, machine), place);
        } catch {
          return refused(Refusal.NotReady);
        }
      }
    } else if (proj.state === SandboxState.Stopped && machine && SERVING_STATES.has(machine.state)) {
      if (proj.baseSha !== null) {
        try {
          await setAside(runOf(deps, machine), placeOf(proj.projectId, proj.port));
        } catch {
          return refused(Refusal.NotReady);
        }
      }
    } else if (ACTIVE_STATES.has(proj.state) || proj.state === SandboxState.Failed || proj.state === SandboxState.Stopped) {
      const stoppedMachine = machine ?? (await deps.store.byId(proj.sandboxId));
      if (stoppedMachine && stoppedMachine.state !== SandboxState.Deleted) {
        const error = await clearStoppedRow(deps, stoppedMachine, proj);
        if (error) {
          return error;
        }
      }
    }
    if (!(await dropHosted(deps.machineProjects, proj.id, proj.state, deps.nowMs()))) {
      return refused(Refusal.NotReady);
    }
  }

  return null;
}

async function unstuck(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow): Promise<MachineProjectRow> {
  if (proj.state !== SandboxState.Stopping || deps.nowMs() - (proj.stoppedAtMs ?? 0) < STOP_RETRY_MS) {
    return proj;
  }

  const retried = await deps.machineProjects.move(proj.id, SandboxState.Stopping, { stoppedAtMs: deps.nowMs() });
  if (retried) {
    await finishStop(deps, machine, retried);
  }

  return (await deps.machineProjects.find(machine.id, proj.projectId)) ?? proj;
}

async function finishStop(deps: HostedDeps, machine: SandboxRow, current: MachineProjectRow): Promise<StopResult> {
  const place = placeOf(current.projectId, current.port);

  try {
    await stopPlaceRun(deps, machine, place, current.shareSessionId);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await failProject(deps, current, current.state, FAILED_STAGE_STOP, reason);

    return StopResult.Unverified;
  }

  const nowMs = deps.nowMs();
  await deps.machineProjects.move(current.id, current.state, { state: SandboxState.Stopped, stoppedAtMs: nowMs, shareSessionId: null });

  return StopResult.Stopped;
}
