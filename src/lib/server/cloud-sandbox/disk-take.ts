import { gunzipSync } from 'node:zlib';
import { Urgency, emptySaved, treeScript, type SavedWork } from './autosave';
import { autosaveMachine, type MachineDeps } from './autosave-all';
import { NOT_FETCHED } from './bootstrap';
import { collectChanges, type Run } from './collect';
import { isDeltaPath, type Delta } from './copy';
import type { SandboxRow } from './ledger-db';
import { holdsPrivate, privateOf, type Private } from './machine-private';
import { KEEPS_DISK, RunState, type SandboxProvider } from './provider';
import { change } from './saved-claim';
import { bringWebEdits } from './web-edits';
import { HeldReason } from '../../../../packages/carry-on/src/secrets';
import { Adding } from './copy';
import { isOwnRepo } from './own-files';
import { LEGACY_PLACE, type Place } from './places';

const START_WAIT_ATTEMPTS = 240;
const START_WAIT_MS = 250;

export enum Disk {
  Stored = 'stored',
  Unproven = 'unproven'
}

export type Taken = { private: Private | null; disk: Disk };

export async function runningAgain(provider: SandboxProvider, name: string): Promise<boolean> {
  for (let attempt = 0; attempt < START_WAIT_ATTEMPTS; attempt++) {
    if ((await provider.view(name)).state === RunState.Running) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, START_WAIT_MS));
  }

  return false;
}

async function onDisk<T>(provider: SandboxProvider, name: string, work: (run: Run) => Promise<T>): Promise<T | null> {
  try {
    const { state } = await provider.view(name);
    if (state === RunState.Stopped) {
      await provider.start(name);
    }
    if (state === RunState.Missing || !(await runningAgain(provider, name))) {
      return null;
    }

    return await work(async (script) => (await provider.run(name, { cmd: 'bash', args: ['-c', script] })).stdout);
  } catch {
    return null;
  } finally {
    await provider.stop(name).catch(() => undefined);
  }
}

async function sameAsCommit(deps: MachineDeps, row: SandboxRow, run: Run, sha: string, place: Place): Promise<boolean> {
  if (isOwnRepo(row.repo)) {
    return false;
  }

  const gh = await deps.github(row.orgId);
  if (!gh) {
    return false;
  }

  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(row.repo, sha), undefined, place);

  return changes.length === 0 && tooBig.length === 0 && !missing;
}

async function sameAsCopy(deps: MachineDeps, row: SandboxRow, run: Run, saved: SavedWork, place: Place): Promise<boolean> {
  if (isOwnRepo(row.repo)) {
    return false;
  }

  const gh = await deps.github(row.orgId);
  if (!gh || !deps.copies || !saved.copy || !isDeltaPath(saved.copy.path)) {
    return false;
  }

  const delta = JSON.parse(gunzipSync(await deps.copies.read(saved.copy.path)).toString()) as Delta;
  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(row.repo, delta.base), undefined, place);
  const files = new Map(delta.files.map((file) => [file.path, file.base64]));
  const held = changes.every((one) => ('deleted' in one ? delta.deleted.includes(one.path) : files.get(one.path) === one.base64));

  return held && tooBig.length === 0 && !missing;
}

async function isStored(deps: MachineDeps, row: SandboxRow, run: Run, place: Place): Promise<boolean> {
  const tree = (await run(treeScript(Adding.Loose, place))).trim();
  if (tree === NOT_FETCHED || tree === '') {
    return tree === NOT_FETCHED;
  }

  const saved = (await deps.saved?.get(row.projectId)) ?? null;
  if (saved?.autosave.savedTree === tree && saved.held.every((one) => one.reason === HeldReason.EnvFile)) {
    return true;
  }
  for (const sha of [row.baseSha, saved?.lastSha]) {
    if (sha && (await sameAsCommit(deps, row, run, sha, place))) {
      return true;
    }
  }

  return saved !== null && sameAsCopy(deps, row, run, saved, place);
}

async function saveNow(deps: MachineDeps, row: SandboxRow): Promise<void> {
  if (!deps.saved || !row.baseSha) {
    return;
  }

  await change(deps.saved, row.projectId, (now) => (now ? { ...now, autosave: { ...now.autosave, retryAtMs: 0 } } : null));
  await autosaveMachine(deps, row, Urgency.Now);
}

export async function diskOf(deps: MachineDeps, row: SandboxRow, name: string, place: Place = LEGACY_PLACE): Promise<Disk> {
  const machine = { ...row, providerName: name };
  const stored = await onDisk(deps.provider, name, (run) => isStored(deps, machine, run, place));

  return stored ? Disk.Stored : Disk.Unproven;
}

export async function takeDisk(deps: MachineDeps, row: SandboxRow, place: Place = LEGACY_PLACE): Promise<Taken> {
  const taken = await onDisk(deps.provider, row.providerName, async (run): Promise<Taken> => {
    const kept = await privateOf(run, place);
    const stored = await bringWebEdits(deps, row)
      .then(() => isStored(deps, row, run, place))
      .then(async (already) => already || (await saveNow(deps, row), isStored(deps, row, run, place)))
      .catch(() => (console.warn(JSON.stringify({ event: 'sandbox_disk_unproven', providerName: row.providerName })), false));

    return { private: kept, disk: kept && stored ? Disk.Stored : Disk.Unproven };
  });

  return taken ?? { private: null, disk: Disk.Unproven };
}

export async function noteClean(deps: MachineDeps, row: SandboxRow, place: Place = LEGACY_PLACE): Promise<void> {
  if (!deps.saved) {
    return;
  }

  const run: Run = async (script) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;
  const clean = await isStored(deps, row, run, place)
    .then(async (stored) => stored && !(await holdsPrivate(run, place)))
    .catch(() => false);

  await change(deps.saved, row.projectId, (now) => (now ? { ...now, cleanAtMs: clean ? deps.nowMs() : null } : null));
}

export async function markDisk(deps: MachineDeps, row: SandboxRow, name: string, disk: Disk): Promise<void> {
  if (!deps.saved) {
    return;
  }

  await change(deps.saved, row.projectId, (now) => {
    if (disk === Disk.Unproven && !now?.taken?.includes(name)) {
      return null;
    }

    const saved = now ?? emptySaved(row.orgId, row.baseSha as string, deps.nowMs());
    const others = (saved.taken ?? []).filter((one) => one !== name);

    return { ...saved, taken: disk === Disk.Stored ? [...others, name] : others };
  });
}

export const provenBefore = (row: SandboxRow, saved: SavedWork | null, name: string): boolean => !KEEPS_DISK[row.provider] || (saved?.taken ?? []).includes(name);
