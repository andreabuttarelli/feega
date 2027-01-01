import { MINUTE_MS } from '$lib/machine-rates';
import {
  HOST_TARBALL,
  Stage,
  appHintOf,
  appOf,
  appProbe,
  bootstrapScript,
  failureOf,
  hostRestart,
  parseFailure,
  stageOf,
  stageProbe,
  storeFailure,
  type AppStatus
} from './bootstrap';
import { warningIn } from './lease';
import { CREDITS_GRACE_MS, STUCK_MS } from './limits';
import type { SandboxRow, SandboxStore } from './ledger-db';
import type { MachineProjectRow, MachineProjects } from './machine-projects';
import { EMPTY_TREE, ownRepoOf } from './own-files';
import { pathsOf, placeOf, type Place } from './places';
import { NotRunning } from './provider';
import {
  Outcome,
  Readiness,
  Refusal,
  StopResult,
  activity,
  archiveOf,
  closeShare,
  envOf,
  openSandbox,
  sharedFor,
  statusOf,
  type Deps,
  type OpenInput,
  type Opened,
  type Status
} from './service';
import { SandboxState } from './states';

export const MAX_HOSTED_PROJECTS = 3;

const ONE_MACHINE_ENV = 'CLOUD_ONE_MACHINE';
const SWITCH_ON = '1';
const PERSONAL_NAME = 'Personal space';
const FAILED_STAGE_CREATE = 'create';
const FAILED_STAGE_TIMEOUT = 'timeout';

const BUILDING_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting]);
const ACTIVE_STATES: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting, SandboxState.Running, SandboxState.Warning]);
const READY_STAGES: ReadonlySet<Stage | null> = new Set([Stage.Ready, Stage.ReadyNoApp]);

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
};

export type HostedStatusInput = {
  personalId: string;
  project: { id: string; name: string; repo: string };
  userId: string;
  orgId: string;
  sha: string | null;
};

export const oneMachineOn = (env: Record<string, string | undefined>): boolean => env[ONE_MACHINE_ENV] === SWITCH_ON;

export async function isHosted(check: HostCheck): Promise<boolean> {
  if (!oneMachineOn(check.env) || check.personalOf) {
    return false;
  }
  if (await check.store.byProject(check.projectId)) {
    return false;
  }

  return check.alone(check.orgId);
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

const needsWake = (machine: SandboxRow, proj: MachineProjectRow): boolean =>
  proj.state === SandboxState.Running &&
  machine.state === SandboxState.Running &&
  machine.startedAtMs !== null &&
  proj.startedAtMs !== null &&
  machine.startedAtMs > proj.startedAtMs;

const stopHostScript = (place: Place): string => {
  const pid = pathsOf(place).pid;

  return [
    `if [ -f ${pid} ]; then`,
    `  kill "$(cat ${pid})" 2>/dev/null || true`,
    `  rm -f ${pid}`,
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

async function evictOldest(deps: HostedDeps, machine: SandboxRow, projectId: string): Promise<Opened | null> {
  const list = await deps.machineProjects.list(machine.id);
  const active = list.filter((item) => item.projectId !== projectId && ACTIVE_STATES.has(item.state));
  if (active.length < MAX_HOSTED_PROJECTS) {
    return null;
  }

  const oldest = [...active].sort((a, b) => (a.lastActivityAtMs ?? a.startedAtMs ?? a.createdAtMs) - (b.lastActivityAtMs ?? b.startedAtMs ?? b.createdAtMs))[0];
  const stopped = await stopHosted(deps, machine, oldest);
  if (stopped === StopResult.Unsaved) {
    return { outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: oldest.projectId };
  }
  if (stopped !== StopResult.Stopped) {
    return { outcome: Outcome.Refused, why: Refusal.NotReady };
  }

  return null;
}

export async function openHosted(deps: HostedDeps, input: OpenInput): Promise<Opened> {
  const personalId = await deps.personalSpace(input.orgId, input.userId);
  const opened = await openSandbox(deps, personalInput(personalId, input));
  if (opened.outcome === Outcome.Refused) {
    return opened;
  }

  const machine = await deps.store.byProject(personalId);
  if (!machine) {
    return { outcome: Outcome.Refused, why: Refusal.NotReady };
  }

  const nowMs = deps.nowMs();
  const existing = await deps.machineProjects.find(machine.id, input.project.id);
  if (existing && ACTIVE_STATES.has(existing.state)) {
    return { outcome: existing.state === SandboxState.Running ? Outcome.Running : Outcome.Started, sid: existing.shareSessionId, state: existing.state };
  }

  const evicted = await evictOldest(deps, machine, input.project.id);
  if (evicted) {
    return evicted;
  }

  const claimed = await deps.machineProjects.claim(machine.id, input.project.id, input.orgId, input.userId);
  if (!claimed) {
    return { outcome: Outcome.Refused, why: Refusal.NoMachines };
  }

  const patch = {
    state: SandboxState.Creating,
    failedStage: null,
    baseSha: input.sha,
    appDir: input.appDir ?? null,
    startedAtMs: null,
    stoppedAtMs: null,
    shareSessionId: null,
    lastActivityAtMs: nowMs
  };
  const updated = (await deps.machineProjects.move(claimed.id, claimed.state, patch)) ?? claimed;

  return { outcome: Outcome.Started, sid: updated.shareSessionId, state: updated.state };
}

async function readPlaceStage(deps: HostedDeps, machine: SandboxRow, place: Place): Promise<string | null> {
  try {
    const { stdout } = await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', stageProbe(place)] });

    return stdout;
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function readPlaceApp(deps: HostedDeps, machine: SandboxRow, place: Place): Promise<AppStatus | null> {
  try {
    const { stdout } = await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', appProbe(place)] });

    return appOf(stdout);
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function startProject(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow, input: HostedStatusInput): Promise<MachineProjectRow> {
  const moved = await deps.machineProjects.move(proj.id, SandboxState.Creating, {
    state: SandboxState.Installing,
    startedAtMs: deps.nowMs(),
    lastActivityAtMs: deps.nowMs()
  });
  if (!moved) {
    return (await deps.machineProjects.find(machine.id, proj.projectId)) ?? proj;
  }

  const sha = moved.baseSha ?? input.sha;
  if (!sha) {
    const failed = await deps.machineProjects.move(moved.id, SandboxState.Installing, {
      state: SandboxState.Failed,
      failedStage: storeFailure({ stage: FAILED_STAGE_CREATE, reason: 'No commit' }),
      stoppedAtMs: deps.nowMs()
    });

    return failed ?? moved;
  }

  const place = placeOf(proj.projectId, moved.port);
  const share = await sharedFor(deps, { userId: input.userId, orgId: input.orgId, project: input.project });
  try {
    const withShare = (await deps.machineProjects.move(moved.id, SandboxState.Installing, { shareSessionId: share.sid })) ?? { ...moved, shareSessionId: share.sid };
    const env = await envOf(deps, share, { userId: input.userId, orgId: input.orgId, projectId: input.project.id });
    const hostPackage = deps.host.bytes ? HOST_TARBALL : deps.host.spec;
    if (deps.host.bytes) {
      await deps.provider.write(machine.providerName, HOST_TARBALL, deps.host.bytes);
    }

    const archive = await archiveOf(deps, { orgId: input.orgId, project: input.project }, sha);
    await deps.provider.run(machine.providerName, {
      cmd: 'bash',
      args: ['-c', bootstrapScript({ repo: input.project.repo, sha, hostPackage, appDir: moved.appDir, appHint: appHintOf(input.project.name), archive }, place)],
      env,
      detached: true
    });

    return withShare;
  } catch (error) {
    await closeShare(deps, share);
    const reason = error instanceof Error ? error.message : String(error);
    const failed = await deps.machineProjects.move(moved.id, SandboxState.Installing, {
      state: SandboxState.Failed,
      failedStage: storeFailure({ stage: FAILED_STAGE_CREATE, reason }),
      stoppedAtMs: deps.nowMs()
    });

    return failed ?? moved;
  }
}

async function advanceHosted(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow): Promise<MachineProjectRow> {
  const place = placeOf(proj.projectId, proj.port);
  const output = await readPlaceStage(deps, machine, place);
  const stage = output === null ? null : stageOf(output);
  const failure = output === null ? null : failureOf(output);
  if (stage === Stage.Failed && failure) {
    const moved = await deps.machineProjects.move(proj.id, proj.state, {
      state: SandboxState.Failed,
      failedStage: storeFailure(failure),
      stoppedAtMs: deps.nowMs()
    });

    return moved ?? proj;
  }

  const overdue = deps.nowMs() - (proj.startedAtMs ?? proj.createdAtMs) > STUCK_MS;
  if (!READY_STAGES.has(stage) && overdue) {
    const moved = await deps.machineProjects.move(proj.id, proj.state, {
      state: SandboxState.Failed,
      failedStage: storeFailure({ stage: FAILED_STAGE_TIMEOUT, reason: `Did not start within ${STUCK_MS / MINUTE_MS} minutes` }),
      stoppedAtMs: deps.nowMs()
    });

    return moved ?? proj;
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

async function wakeHost(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow, input: HostedStatusInput): Promise<MachineProjectRow> {
  const place = placeOf(proj.projectId, proj.port);
  const current = proj.shareSessionId ? await deps.shares.session(proj.shareSessionId) : null;
  const share = current && !current.ended ? current : await sharedFor(deps, { userId: input.userId, orgId: input.orgId, project: input.project });
  const env = await envOf(deps, share, { userId: input.userId, orgId: input.orgId, projectId: input.project.id });
  await deps.provider.run(machine.providerName, {
    cmd: 'bash',
    args: ['-c', hostRestart(proj.appDir, appHintOf(input.project.name), place)],
    env,
    detached: true
  });

  const moved = await deps.machineProjects.move(proj.id, SandboxState.Running, {
    startedAtMs: machine.startedAtMs,
    shareSessionId: share.sid,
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

  if (machine.state === SandboxState.Running && proj.state === SandboxState.Creating) {
    proj = await startProject(deps, machine, proj, input);
  } else if (machine.state === SandboxState.Running && (proj.state === SandboxState.Installing || proj.state === SandboxState.Starting)) {
    proj = await advanceHosted(deps, machine, proj);
  } else if (needsWake(machine, proj)) {
    proj = await wakeHost(deps, machine, proj, input);
  }

  const running = proj.state === SandboxState.Running;
  if (running && proj.shareSessionId) {
    await deps.shares.touch(proj.shareSessionId, deps.nowMs());
  }

  const place = placeOf(proj.projectId, proj.port);
  const earlyCheck = (proj.state === SandboxState.Installing || proj.state === SandboxState.Starting) && proj.shareSessionId !== null;
  const app = machine.state === SandboxState.Running && (running || earlyCheck) ? await readPlaceApp(deps, machine, place) : null;
  const failure = proj.state === SandboxState.Failed && proj.failedStage ? parseFailure(proj.failedStage) : null;

  return {
    capStopsAtMs: null,
    stoppedByCap: false,
    saved: null,
    state: proj.state,
    sid: proj.shareSessionId,
    deadlineMs: machine.deadlineAtMs,
    warnInMs: running ? warningIn(machine.deadlineAtMs, deps.nowMs()) : null,
    failedStage: failure?.stage ?? null,
    failedReason: failure?.reason || null,
    app,
    readiness: running ? readinessOf(app) : null,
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

export async function stopHosted(deps: HostedDeps, machine: SandboxRow, proj: MachineProjectRow): Promise<StopResult> {
  const place = placeOf(proj.projectId, proj.port);
  if (!deps.savePlace || !(await deps.savePlace(machine, proj.projectId, place))) {
    return StopResult.Unsaved;
  }

  const stopping = await deps.machineProjects.move(proj.id, proj.state, { state: SandboxState.Stopping });
  const current = stopping ?? proj;

  try {
    await deps.provider.run(machine.providerName, { cmd: 'bash', args: ['-c', stopHostScript(place)] });
  } catch (error) {
    if (!(error instanceof NotRunning)) {
      throw error;
    }
  }

  const nowMs = deps.nowMs();
  if (current.shareSessionId) {
    await deps.shares.close(current.shareSessionId, nowMs).catch(() => undefined);
  }

  await deps.machineProjects.move(current.id, current.state, { state: SandboxState.Stopped, stoppedAtMs: nowMs });

  return StopResult.Stopped;
}
