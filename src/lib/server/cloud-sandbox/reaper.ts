import { cleanSaved } from './clean-saved';
import { autosaveAll } from './autosave-all';
import { anomaliesOf } from './anomaly';
import { ALERT_RUNNING_MS, BOOT_STALL_MS, CAP_GRACE_MS, DAY_WINDOW_MS, HOLD_FOR_SAVE_MS, HOUR_MS, IDLE_DELETE_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, ORPHAN_DELETE_AFTER_MS, ORPHAN_STOP_AFTER_MS, REAP_BUDGET_MS, REAP_GRACE_MS, SANDBOX_TIMEOUT_MS, STUCK_MS } from './limits';
import { bookSession } from './cost';
import { NotReady, type SandboxRow, type SessionRecord } from './ledger-db';
import { leftoverOf, staleSnapshot } from './leftovers';
import { RunState, type ProviderSandbox, type ProviderView, KEEPS_DISK, ProviderKind } from './provider';
import { ReconcileAction } from './reconcile';
import { refreshCredentials } from './credential-delivery';
import { Alert, tell } from './backstop';
import { Holder, holderOf } from './saved-proof';
import { DUE, Due, lastLifeOf, startOf } from './due';
import { ranInMs } from './time-ran';
import { carriedOver, StopCause, StopResult, closeRow, cloudFull, fail, headroom, namesOf, noteReconcile, stopSandbox, type Deps } from './service';
import { change } from './saved-claim';
import { putBack, retire, Retired } from './retire';
import { provenBefore } from './disk-take';
import { NeighbourScope, neighboursOf } from './neighbours';
import { SandboxState, isLive } from './states';

export type Tally = { closed: number; stopped: number; failed: number; capped: number; orphans: number; strays: number; expired: number; idle: number; errors: number; deleted: number; flagged: number; snapshots: number; held: number; leftovers: number; late: number; warned: number; relented: number; ghosts: number; shares: number };

enum Verdict {
  Keep = 'keep',
  Close = 'close',
  Fail = 'fail',
  Expire = 'expire',
  Overdue = 'overdue',
  CapWarn = 'cap_warn',
  Cap = 'cap',
  CapClear = 'cap_clear',
  Idle = 'idle',
  Restop = 'restop',
  Orphan = 'orphan',
  OrphanStop = 'orphan_stop',
  Second = 'second',
  PutBack = 'put_back',
  Stray = 'stray'
}

type Acting = Exclude<Verdict, Verdict.Keep>;

type InTime = () => boolean;

const TAG_APP = { app: 'feega-sandbox' };
const SECOND_DELETE_AFTER_MS = DAY_WINDOW_MS;
const FAILED_STAGE_STUCK = 'stuck';

const GONE: ReadonlySet<RunState> = new Set([RunState.Stopped, RunState.Missing, RunState.Failed]);
const BILLING: ReadonlySet<RunState> = new Set([RunState.Running, RunState.Pending]);
const BUILDING: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting]);
const SERVING: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);

type Case = { row: SandboxRow; view: ProviderView; nowMs: number; overCap: boolean };

const beingMade = (row: SandboxRow, nowMs: number): boolean => BUILDING.has(row.state) && nowMs - startOf(row) <= BOOT_STALL_MS;

const RULES: { when: (input: Case) => boolean; verdict: Verdict }[] = [
  { when: ({ row, view, nowMs }) => GONE.has(view.state) && !beingMade(row, nowMs), verdict: Verdict.Close },
  { when: ({ row, nowMs }) => BUILDING.has(row.state) && nowMs - startOf(row) > STUCK_MS, verdict: Verdict.Fail },
  { when: ({ row, nowMs }) => DUE[Due.Expired](row, nowMs), verdict: Verdict.Expire },
  { when: ({ row, nowMs }) => DUE[Due.Overdue](row, nowMs), verdict: Verdict.Overdue },
  { when: ({ row, overCap }) => SERVING.has(row.state) && overCap && row.capStopAtMs === null, verdict: Verdict.CapWarn },
  { when: ({ row, overCap, nowMs }) => SERVING.has(row.state) && overCap && row.capStopAtMs !== null && nowMs >= row.capStopAtMs, verdict: Verdict.Cap },
  { when: ({ row, overCap }) => SERVING.has(row.state) && !overCap && row.capStopAtMs !== null, verdict: Verdict.CapClear },
  { when: ({ row, nowMs }) => DUE[Due.Idle](row, nowMs), verdict: Verdict.Idle },
  { when: ({ row, view }) => row.state === SandboxState.Stopping && BILLING.has(view.state), verdict: Verdict.Restop }
];

type Found = { row: SandboxRow | null; view: ProviderView; ageMs: number; matched: boolean; second: boolean; proven: boolean };

const STRAY_RULES: { when: (input: Found) => boolean; verdict: Verdict }[] = [
  { when: ({ row, ageMs }) => row === null && ageMs < ORPHAN_STOP_AFTER_MS, verdict: Verdict.Keep },
  { when: ({ row, view }) => row === null && BILLING.has(view.state), verdict: Verdict.OrphanStop },
  { when: ({ row, ageMs, second, proven }) => row === null && second && proven && ageMs >= SECOND_DELETE_AFTER_MS, verdict: Verdict.Second },
  { when: ({ row, ageMs, matched }) => row === null && ageMs >= ORPHAN_DELETE_AFTER_MS && !matched, verdict: Verdict.Orphan },
  { when: ({ row, view }) => row !== null && !isLive(row.state) && BILLING.has(view.state), verdict: Verdict.Stray },
  { when: ({ row, view }) => row?.state === SandboxState.Deleted && KEEPS_DISK[row.provider] && view.state === RunState.Stopped, verdict: Verdict.PutBack }
];

const verdictOf = (input: Case): Verdict => RULES.find((rule) => rule.when(input))?.verdict ?? Verdict.Keep;

const strayOf = (input: Found): Verdict => STRAY_RULES.find((rule) => rule.when(input))?.verdict ?? Verdict.Keep;

const empty = (): Tally => ({ closed: 0, stopped: 0, failed: 0, capped: 0, orphans: 0, strays: 0, expired: 0, idle: 0, errors: 0, deleted: 0, flagged: 0, snapshots: 0, held: 0, leftovers: 0, late: 0, warned: 0, relented: 0, ghosts: 0, shares: 0 });

const OUTCOME: Record<Acting, { tally: keyof Tally; action: ReconcileAction; reason: string }> = {
  [Verdict.Close]: { tally: 'closed', action: ReconcileAction.Close, reason: 'provider already stopped it' },
  [Verdict.Fail]: { tally: 'failed', action: ReconcileAction.FailStuck, reason: 'did not finish booting' },
  [Verdict.Expire]: { tally: 'expired', action: ReconcileAction.StopExpired, reason: 'past the maximum lifetime' },
  [Verdict.Overdue]: { tally: 'stopped', action: ReconcileAction.StopOverdue, reason: 'past its deadline' },
  [Verdict.CapWarn]: { tally: 'warned', action: ReconcileAction.WarnCapped, reason: 'org over its cap, machine warned' },
  [Verdict.CapClear]: { tally: 'relented', action: ReconcileAction.ClearCapped, reason: 'org back under its cap' },
  [Verdict.Cap]: { tally: 'capped', action: ReconcileAction.StopCapped, reason: 'org over its cap' },
  [Verdict.Idle]: { tally: 'idle', action: ReconcileAction.StopIdle, reason: 'no activity inside the idle window' },
  [Verdict.Restop]: { tally: 'stopped', action: ReconcileAction.RestopParked, reason: 'stuck stopping while still running' },
  [Verdict.Orphan]: { tally: 'orphans', action: ReconcileAction.RemoveOrphan, reason: 'no row knows it, and no project carries its name, for a day' },
  [Verdict.OrphanStop]: { tally: 'orphans', action: ReconcileAction.StopOrphan, reason: 'no row knows it' },
  [Verdict.Second]: { tally: 'leftovers', action: ReconcileAction.RemoveSecond, reason: 'the project runs on its other machine and its work is saved' },
  [Verdict.PutBack]: { tally: 'held', action: ReconcileAction.KeepUnsaved, reason: 'read as deleted while its disk is still there' },
  [Verdict.Stray]: { tally: 'strays', action: ReconcileAction.StopStray, reason: 'running while its row is not live' }
};

const heldTooLong = (deps: Deps, dueAtMs: number): boolean => deps.nowMs() - dueAtMs > HOLD_FOR_SAVE_MS;

async function removeUnowned(deps: Deps, name: string): Promise<StopResult | void> {
  if (KEEPS_DISK[deps.kind ?? ProviderKind.Vercel]) {
    console.warn(JSON.stringify({ event: 'sandbox_orphan_kept', providerName: name }));

    return StopResult.Kept;
  }

  await deps.provider.remove(name);
}

const ACT: Record<Acting, (deps: Deps, row: SandboxRow, name: string) => Promise<unknown>> = {
  [Verdict.Close]: (deps, row) => closeRow(deps, row),
  [Verdict.Fail]: (deps, row) => fail(deps, row, FAILED_STAGE_STUCK),
  [Verdict.Expire]: (deps, row) => stopSandbox(deps, row, heldTooLong(deps, startOf(row) + MAX_SESSION_MS) ? StopCause.Forced : StopCause.Expired, Due.Expired),
  [Verdict.Overdue]: (deps, row) => stopSandbox(deps, row, heldTooLong(deps, lastLifeOf(row) + IDLE_WINDOW_MS + REAP_GRACE_MS) ? StopCause.Forced : StopCause.Overdue, Due.Overdue),
  [Verdict.CapWarn]: (deps, row) => deps.store.patch(row.id, [row.state], { capStopAtMs: deps.nowMs() + CAP_GRACE_MS }),
  [Verdict.CapClear]: (deps, row) => deps.store.patch(row.id, [row.state], { capStopAtMs: null }),
  [Verdict.Cap]: (deps, row) => stopSandbox(deps, row, heldTooLong(deps, startOf(row) + MAX_SESSION_MS) ? StopCause.Forced : StopCause.Capped),
  [Verdict.Idle]: (deps, row) => stopSandbox(deps, row, heldTooLong(deps, lastLifeOf(row) + IDLE_WINDOW_MS + REAP_GRACE_MS) ? StopCause.Forced : StopCause.Idle, Due.Idle),
  [Verdict.Restop]: (deps, row) => stopSandbox(deps, row, StopCause.Restop),
  [Verdict.Orphan]: (deps, _row, name) => removeUnowned(deps, name),
  [Verdict.OrphanStop]: (deps, _row, name) => deps.provider.stop(name),
  [Verdict.Second]: (deps, _row, name) => deps.provider.remove(name),
  [Verdict.PutBack]: (deps, row) => putBack(deps, row, SandboxState.Stopped),
  [Verdict.Stray]: (deps, row) => stopSandbox(deps, row, StopCause.Stray)
};

async function keepAlive(deps: Deps, row: SandboxRow): Promise<void> {
  const view = await deps.provider.extend(row.providerName, SANDBOX_TIMEOUT_MS);

  await deps.store.patch(row.id, [row.state], { deadlineAtMs: view.deadlineMs });
}

async function settle(deps: Deps, tally: Tally, verdict: Acting, row: SandboxRow | null, name: string): Promise<void> {
  const { tally: key, action, reason } = OUTCOME[verdict];

  let done: unknown;
  try {
    done = await ACT[verdict](deps, row as SandboxRow, name);
  } catch (error) {
    if (verdict !== Verdict.CapWarn) {
      throw error;
    }

    console.error(JSON.stringify({ event: 'sandbox_cap_warning_failed', providerName: name, message: error instanceof Error ? error.message : String(error) }));

    return settle(deps, tally, Verdict.Cap, row, name);
  }
  if (done === StopResult.Kept) {
    return;
  }
  if (done === StopResult.Unsaved) {
    console.warn(JSON.stringify({ event: 'sandbox_held_unsaved', providerName: name, verdict }));
    tally.held++;
    await keepAlive(deps, row as SandboxRow);

    return;
  }

  await noteReconcile(deps, action, { row, providerName: name }, reason);
  tally[key]++;
}

const CLEANING_WINDOW_MINUTES = 5;
const isCleaningHour = (nowMs: number): boolean => new Date(nowMs).getUTCMinutes() < CLEANING_WINDOW_MINUTES;

async function attempt(tally: Tally, name: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    tally.errors++;
    console.error(JSON.stringify({ event: 'sandbox_reap_error', providerName: name, message: error instanceof Error ? error.message : String(error) }));
  }
}

async function flagAnomalies(deps: Deps): Promise<number> {
  const nowMs = deps.nowMs();
  const uses = await deps.store.usageSince(nowMs - DAY_WINDOW_MS - MAX_SESSION_MS);
  const resolved = await deps.store.resolvedSince(nowMs - DAY_WINDOW_MS);
  let flagged = 0;

  for (const one of anomaliesOf(uses, nowMs, resolved)) {
    flagged += Number(await deps.store.flag(one.subject, one.id, one.reason, nowMs));
  }

  return flagged;
}

async function flagWhereReady(deps: Deps): Promise<number> {
  try {
    return await flagAnomalies(deps);
  } catch (error) {
    if (error instanceof NotReady) {
      return 0;
    }
    throw error;
  }
}

function warnLong(row: SandboxRow, nowMs: number): void {
  if (SERVING.has(row.state) && nowMs - startOf(row) > ALERT_RUNNING_MS) {
    console.error(JSON.stringify({ event: 'sandbox_running_long', providerName: row.providerName, hours: Math.round(((nowMs - startOf(row)) / HOUR_MS) * 10) / 10 }));
  }
}

async function reapLive(deps: Deps, tally: Tally, nowMs: number, inTime: InTime): Promise<Set<string>> {
  const capped = new Map<string, boolean>();
  const seen = new Set<string>();
  const full = await cloudFull(deps);

  for (const row of await deps.store.live()) {
    seen.add(row.providerName);
    if (!inTime()) {
      tally.late++;
      continue;
    }

    await attempt(tally, row.providerName, async () => {
      const view = await deps.provider.view(row.providerName);
      if (!capped.has(row.orgId)) {
        capped.set(row.orgId, full || (await headroom(deps, row.orgId)) !== null);
      }

      const verdict = verdictOf({ row, view, nowMs, overCap: capped.get(row.orgId) ?? false });
      if (verdict === Verdict.Keep) {
        warnLong(row, nowMs);
        row.shareSessionId && SERVING.has(row.state) && (await deps.shares.touch(row.shareSessionId, nowMs));

        return;
      }

      await settle(deps, tally, verdict, row, row.providerName);
    });
  }

  return seen;
}

async function carriesProjectName(deps: Deps, box: ProviderSandbox | undefined, name: string): Promise<boolean> {
  const orgId = box?.tags.org;
  if (!orgId) {
    return true;
  }

  try {
    return (await deps.store.projectIdsOf(orgId)).some((projectId) => namesOf(orgId, projectId).includes(name));
  } catch {
    return true;
  }
}

async function secondOf(deps: Deps, box: ProviderSandbox | undefined, name: string): Promise<{ second: boolean; proven: boolean }> {
  const projectId = box?.tags.project;
  const owner = projectId ? await deps.store.byProject(projectId) : null;
  if (!owner || owner.providerName === name || !namesOf(owner.orgId, owner.projectId).includes(name)) {
    return { second: false, proven: false };
  }

  const ownSaved = (await deps.saved?.get(owner.projectId)) ?? null;
  const workKept = holderOf(ownSaved, owner.lastActivityAtMs ?? 0) !== Holder.None;
  const read = provenBefore(owner, ownSaved, name);
  if (!(KEEPS_DISK[owner.provider] ? read : workKept) || !(await carriedOver(deps, owner.providerName))) {
    return { second: true, proven: false };
  }

  const others = await neighboursOf(deps, owner, NeighbourScope.All);
  for (const one of others) {
    const saved = (await deps.saved?.get(one.projectId)) ?? null;
    const oneKept = KEEPS_DISK[owner.provider] ? provenBefore(owner, saved, name) : holderOf(saved, owner.lastActivityAtMs ?? 0) !== Holder.None;
    if (!oneKept || !(await carriedOver(deps, owner.providerName, one.place))) {
      return { second: true, proven: false };
    }
  }
  for (const one of await neighboursOf(deps, owner, NeighbourScope.Left)) {
    if (!(await carriedOver(deps, owner.providerName, one.place))) {
      return { second: true, proven: false };
    }
  }

  return { second: true, proven: true };
}

async function reapStrays(deps: Deps, tally: Tally, seen: Set<string>, nowMs: number, inTime: InTime): Promise<void> {
  const boxes = new Map((await deps.provider.all()).map((box) => [box.name, box]));

  for (const name of await deps.provider.tagged(TAG_APP)) {
    if (seen.has(name)) {
      continue;
    }
    if (!inTime()) {
      tally.late++;
      continue;
    }

    await attempt(tally, name, async () => {
      const box = boxes.get(name);
      const row = await deps.store.byName(name);
      const ageMs = box ? nowMs - box.createdAtMs : 0;
      const { second, proven } = row === null ? await secondOf(deps, box, name) : { second: false, proven: false };
      const matched = second || row !== null || ageMs < ORPHAN_DELETE_AFTER_MS ? true : await carriesProjectName(deps, box, name);
      const verdict = strayOf({ row, view: await deps.provider.view(name), ageMs, matched, second, proven });
      if (verdict !== Verdict.Keep) {
        await settle(deps, tally, verdict as Acting, row, name);
      }
    });
  }
}

const GHOST_STOP_REASON = 'orphan';

async function endOf(deps: Deps, row: SandboxRow | null, one: SessionRecord, nowMs: number): Promise<{ stoppedAtMs: number; ranMs: number | null }> {
  const found = row ? (await deps.provider.sessions(row.providerName).catch(() => [])).find((session) => session.id === one.providerSessionId) : undefined;
  const reported = found?.stoppedAtMs ?? null;
  const rebooted = row && row.startedAtMs !== null && row.startedAtMs > one.startedAtMs ? row.startedAtMs : Infinity;
  const known = row ? Math.min(row.stoppedAtMs ?? row.lastActivityAtMs ?? one.startedAtMs, rebooted) : one.startedAtMs;

  return { stoppedAtMs: Math.min(Math.max(reported ?? known, one.startedAtMs), nowMs), ranMs: found?.durationMs ?? null };
}

async function reapGhosts(deps: Deps, tally: Tally, nowMs: number): Promise<void> {
  for (const one of await deps.store.openSessions()) {
    await attempt(tally, one.providerSessionId, async () => {
      const row = await deps.store.byProject(one.projectId);
      const view = row ? await deps.provider.view(row.providerName).catch(() => undefined) : null;
      if (view === undefined || (view && !GONE.has(view.state) && view.sessionId === one.providerSessionId)) {
        return;
      }

      const { stoppedAtMs, ranMs } = await endOf(deps, row, one, nowMs);
      const durationMs = ranInMs({ startedAtMs: one.startedAtMs, stoppedAtMs, durationMs: ranMs }, 0, nowMs);
      const { micros, worstCase } = bookSession({ durationMs, activeCpuMs: null, deadlineWallMs: durationMs }, one.provider, one.size);
      await deps.store.book({ ...one, stoppedAtMs, stopReason: GHOST_STOP_REASON, durationMs, costMicros: micros, costIsWorstCase: worstCase, reconciledAtMs: nowMs });
      await noteReconcile(deps, ReconcileAction.CloseGhost, { row, providerName: row?.providerName ?? one.providerSessionId }, 'its machine no longer exists');
      tally.ghosts++;
    });
  }
}

async function reapShares(deps: Deps, tally: Tally, nowMs: number): Promise<void> {
  const served = new Set((await deps.store.live()).map((row) => row.shareSessionId));

  for (const sid of (await deps.shares.neverHosted?.(nowMs)) ?? []) {
    if (served.has(sid)) {
      continue;
    }

    await deps.shares.close(sid, nowMs);
    console.warn(JSON.stringify({ event: 'share_never_hosted', sid }));
    tally.shares++;
  }
}

async function keepDisk(deps: Deps, row: SandboxRow): Promise<void> {
  const saved = await deps.saved?.get(row.projectId);
  if (!deps.saved || !saved || saved.keptIdleAtMs) {
    return;
  }

  await change(deps.saved, row.projectId, (now) => ({ ...(now ?? saved), keptIdleAtMs: deps.nowMs() }));
  await noteReconcile(deps, ReconcileAction.KeepUnsaved, { row, providerName: row.providerName }, 'idle past the retention period, nothing proves its disk is stored elsewhere');
}

async function reapIdle(deps: Deps, tally: Tally, nowMs: number, inTime: InTime): Promise<void> {
  for (const row of await deps.store.idle(nowMs - IDLE_DELETE_MS)) {
    if (!inTime()) {
      tally.late++;
      continue;
    }

    await attempt(tally, row.providerName, async () => {
      const holder = holderOf((await deps.saved?.get(row.projectId)) ?? null, row.lastActivityAtMs ?? 0);
      if (holder === Holder.None) {
        (await tell(deps, row, Alert.NotSaved)) && (await noteReconcile(deps, ReconcileAction.KeepUnsaved, { row, providerName: row.providerName }, 'idle past the retention period, its work is not saved'));

        return;
      }

      if (KEEPS_DISK[row.provider]) {
        const retired = await retire(deps, row);
        retired === Retired.Deleted ? tally.deleted++ : await keepDisk(deps, row);

        return;
      }

      await Promise.all(namesOf(row.orgId, row.projectId).map((name) => deps.provider.remove(name)));
      await deps.store.move(row.id, [SandboxState.Stopped, SandboxState.Failed], SandboxState.Deleted);
      await noteReconcile(deps, ReconcileAction.DeleteIdle, { row, providerName: row.providerName }, 'idle for the retention period');
      tally.deleted++;
      if (holder === Holder.Copy) {
        await deps.alert?.(row, Alert.Removed);
      }
    });
  }
}

async function reapSnapshots(deps: Deps, tally: Tally, nowMs: number): Promise<void> {
  const baseId = deps.baseSnapshotId ?? null;

  for (const snapshot of await deps.provider.snapshots()) {
    if (!staleSnapshot(snapshot, { nowMs, baseId })) {
      continue;
    }

    await attempt(tally, snapshot.id, async () => {
      await deps.provider.dropSnapshot(snapshot.id);
      await noteReconcile(deps, ReconcileAction.DeleteSnapshot, { row: null, providerName: snapshot.id }, 'only the base snapshot is kept');
      tally.snapshots++;
    });
  }
}

async function reapLeftovers(deps: Deps, tally: Tally, nowMs: number, seen: Set<string>, inTime: InTime): Promise<void> {
  for (const box of await deps.provider.all()) {
    const leftover = seen.has(box.name) ? null : leftoverOf(box, { nowMs });
    if (!leftover) {
      continue;
    }
    if (!inTime()) {
      tally.late++;
      continue;
    }

    await attempt(tally, box.name, async () => {
      await deps.provider.remove(box.name);
      await noteReconcile(deps, ReconcileAction.RemoveLeftover, { row: null, providerName: box.name }, leftover);
      tally.leftovers++;
    });
  }
}

export async function reap(deps: Deps): Promise<Tally> {
  const tally = empty();
  const nowMs = deps.nowMs();
  const inTime: InTime = () => deps.nowMs() - nowMs < REAP_BUDGET_MS;
  const autosaveInTime: InTime = () => deps.nowMs() - nowMs < REAP_BUDGET_MS / 2;

  await attempt(tally, 'autosave', async () => void (await autosaveAll({ store: deps.store, provider: deps.provider, saved: deps.saved, copies: deps.copies, github: deps.github ?? (async () => null), nowMs: deps.nowMs, inTime: autosaveInTime, machineProjects: deps.machineProjects, repoOf: deps.repoOf })));
  const seen = await reapLive(deps, tally, nowMs, inTime);
  await reapStrays(deps, tally, seen, nowMs, inTime);
  await attempt(tally, 'ghosts', () => reapGhosts(deps, tally, nowMs));
  await attempt(tally, 'shares', () => reapShares(deps, tally, nowMs));
  await attempt(tally, 'leftovers', () => reapLeftovers(deps, tally, nowMs, seen, inTime));
  await reapIdle(deps, tally, nowMs, inTime);
  await attempt(tally, 'cleaning', async () => (deps.cleaning && isCleaningHour(nowMs) ? cleanSaved(deps.cleaning) : undefined));
  await attempt(tally, 'credentials', async () => void (await refreshCredentials(deps, await deps.store.live())));
  await attempt(tally, 'snapshots', () => reapSnapshots(deps, tally, nowMs));
  tally.flagged = await flagWhereReady(deps);

  return tally;
}

export async function stopAll(deps: Deps): Promise<{ stopped: number }> {
  const names = await deps.provider.tagged(TAG_APP);

  for (const name of names) {
    await deps.provider.stop(name);
  }
  const rows = await deps.store.live().catch((error: unknown) => {
    if (error instanceof NotReady) {
      return [];
    }
    throw error;
  });
  for (const row of rows.filter((one) => isLive(one.state))) {
    await closeRow(deps, row);
  }

  return { stopped: names.length };
}
