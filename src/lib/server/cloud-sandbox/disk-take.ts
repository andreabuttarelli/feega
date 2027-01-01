import { gunzipSync } from 'node:zlib';
import { Urgency, emptySaved, savingOf, treeScript, type SaveTarget, type SavedWork, type Saving } from './autosave';
import { autosaveMachine, type MachineDeps } from './autosave-all';
import { NOT_FETCHED } from './bootstrap';
import { collectChanges, type Run } from './collect';
import { isDeltaPath, type Delta } from './copy';
import type { SandboxRow } from './ledger-db';
import { holdsPrivate, privateOf, type Private } from './machine-private';
import type { Place } from './places';
import { KEEPS_DISK, RunState, type SandboxProvider } from './provider';
import { change } from './saved-claim';
import { bringWebEdits } from './web-edits';
import { HeldReason } from '../../../../packages/carry-on/src/secrets';
import { Adding } from './copy';
import { isOwnRepo } from './own-files';

const START_WAIT_ATTEMPTS = 240;
const START_WAIT_MS = 250;

export enum Disk {
  Stored = 'stored',
  Unproven = 'unproven'
}

export type Taken = { private: Private | null; disk: Disk };

export type TakeOptions = {
  inUse?: () => Promise<boolean>;
  afterStored?: (run: Run) => Promise<void>;
};

export async function runningAgain(provider: SandboxProvider, name: string): Promise<boolean> {
  for (let attempt = 0; attempt < START_WAIT_ATTEMPTS; attempt++) {
    if ((await provider.view(name)).state === RunState.Running) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, START_WAIT_MS));
  }

  return false;
}

async function onDisk<T>(
  provider: SandboxProvider,
  name: string,
  work: (run: Run) => Promise<T>,
  missed: T,
  inUse?: () => Promise<boolean>
): Promise<T> {
  try {
    const { state } = await provider.view(name);
    if (state === RunState.Stopped) {
      await provider.start(name);
    }
    if (state === RunState.Missing || !(await runningAgain(provider, name))) {
      return missed;
    }

    return await work(async (script) => (await provider.run(name, { cmd: 'bash', args: ['-c', script] })).stdout);
  } catch {
    return missed;
  } finally {
    if (!(await inUse?.().catch(() => true))) {
      await provider.stop(name).catch(() => undefined);
    }
  }
}

async function sameAsCommit(deps: MachineDeps, saving: Saving, run: Run, sha: string): Promise<boolean> {
  const { row, repo, place } = saving;
  if (isOwnRepo(repo)) {
    return false;
  }

  const gh = await deps.github(row.orgId);
  if (!gh) {
    return false;
  }

  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(repo, sha), undefined, place);

  return changes.length === 0 && tooBig.length === 0 && !missing;
}

async function sameAsCopy(deps: MachineDeps, saving: Saving, run: Run, saved: SavedWork): Promise<boolean> {
  const { row, repo, place } = saving;
  if (isOwnRepo(repo)) {
    return false;
  }

  const gh = await deps.github(row.orgId);
  if (!gh || !deps.copies || !saved.copy || !isDeltaPath(saved.copy.path)) {
    return false;
  }

  const delta = JSON.parse(gunzipSync(await deps.copies.read(saved.copy.path)).toString()) as Delta;
  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(repo, delta.base), undefined, place);
  const files = new Map(delta.files.map((file) => [file.path, file.base64]));
  const held = changes.every((one) => ('deleted' in one ? delta.deleted.includes(one.path) : files.get(one.path) === one.base64));

  return held && tooBig.length === 0 && !missing;
}

async function isStored(deps: MachineDeps, saving: Saving, run: Run): Promise<boolean> {
  const { projectId, place } = saving;
  const tree = (await run(treeScript(Adding.Loose, place))).trim();
  if (tree === NOT_FETCHED || tree === '') {
    return tree === NOT_FETCHED;
  }

  const saved = (await deps.saved?.get(projectId)) ?? null;
  if (saved?.autosave.savedTree === tree && saved.held.every((one) => one.reason === HeldReason.EnvFile)) {
    return true;
  }
  for (const sha of [saving.baseSha, saved?.lastSha]) {
    if (sha && (await sameAsCommit(deps, saving, run, sha))) {
      return true;
    }
  }

  return saved !== null && sameAsCopy(deps, saving, run, saved);
}

async function saveNow(deps: MachineDeps, target: SaveTarget): Promise<void> {
  const saving = savingOf(target);
  if (!deps.saved || !saving.baseSha) {
    return;
  }

  await change(deps.saved, saving.projectId, (now) => (now ? { ...now, autosave: { ...now.autosave, retryAtMs: 0 } } : null));
  await autosaveMachine(deps, saving, Urgency.Now);
}

export async function diskOf(deps: MachineDeps, target: SaveTarget, name: string): Promise<Disk> {
  const saving = savingOf(target);
  const named = { ...saving, row: { ...saving.row, providerName: name } };
  const stored = await onDisk(deps.provider, name, (run) => isStored(deps, named, run), false);

  return stored ? Disk.Stored : Disk.Unproven;
}

const UNPROVEN: Taken = { private: null, disk: Disk.Unproven };

async function taking(deps: MachineDeps, saving: Saving, run: Run): Promise<Taken> {
  const { row, place: where } = saving;
  const kept = await privateOf(run, where);
  const stored = await bringWebEdits(deps, saving)
    .then(() => isStored(deps, saving, run))
    .then(async (already) => already || (await saveNow(deps, saving), isStored(deps, saving, run)))
    .catch(() => (console.warn(JSON.stringify({ event: 'sandbox_disk_unproven', providerName: row.providerName })), false));

  return { private: kept, disk: kept && stored ? Disk.Stored : Disk.Unproven };
}

export async function takeDisk(deps: MachineDeps, target: SaveTarget, options?: TakeOptions): Promise<Taken> {
  const saving = savingOf(target);

  return onDisk(
    deps.provider,
    saving.row.providerName,
    async (run) => {
      const taken = await taking(deps, saving, run);
      if (taken.disk === Disk.Stored && options?.afterStored) {
        await options.afterStored(run);
      }

      return taken;
    },
    UNPROVEN,
    options?.inUse
  );
}

export type TakenDisks = { taken: Taken[]; waiting: (Private | null)[] };

export async function takeDisks(deps: MachineDeps, targets: SaveTarget[], left: Place[] = []): Promise<TakenDisks> {
  const savings = targets.map(savingOf);
  if (savings.length === 0) {
    return { taken: [], waiting: [] };
  }

  const missed = { taken: savings.map(() => UNPROVEN), waiting: left.map(() => null) };

  return onDisk(
    deps.provider,
    savings[0].row.providerName,
    async (run) => {
      const taken: Taken[] = [];
      for (const saving of savings) {
        taken.push(await taking(deps, saving, run).catch(() => UNPROVEN));
      }

      const waiting: (Private | null)[] = [];
      for (const place of left) {
        waiting.push(await privateOf(run, place).catch(() => null));
      }

      return { taken, waiting };
    },
    missed
  );
}

export async function noteClean(deps: MachineDeps, target: SaveTarget): Promise<void> {
  if (!deps.saved) {
    return;
  }

  const saving = savingOf(target);
  const { row, projectId, place: where } = saving;
  const run: Run = async (script) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;
  const clean = await isStored(deps, saving, run)
    .then(async (stored) => stored && !(await holdsPrivate(run, where)))
    .catch(() => false);

  await change(deps.saved, projectId, (now) => (now ? { ...now, cleanAtMs: clean ? deps.nowMs() : null } : null));
}

export async function markDisk(deps: MachineDeps, target: SaveTarget, name: string, disk: Disk): Promise<void> {
  if (!deps.saved) {
    return;
  }

  const saving = savingOf(target);
  const { row, projectId } = saving;
  await change(deps.saved, projectId, (now) => {
    if (disk === Disk.Unproven && !now?.taken?.includes(name)) {
      return null;
    }

    const saved = now ?? emptySaved(row.orgId, saving.baseSha as string, deps.nowMs());
    const others = (saved.taken ?? []).filter((one) => one !== name);

    return { ...saved, taken: disk === Disk.Stored ? [...others, name] : others };
  });
}

export const provenBefore = (row: SandboxRow, saved: SavedWork | null, name: string): boolean => !KEEPS_DISK[row.provider] || (saved?.taken ?? []).includes(name);
