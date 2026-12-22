import { createHash } from 'node:crypto';
import { readFile, readdir, rm, stat } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { writeAtomic } from './atomic-write';
import { SETTINGS_DIR } from './settings-path';
import { Place, Reason, type Snapshot } from './snapshot';

export { Place, Reason, type Snapshot };

type Deps = { root: string; home: string; now?: () => number; keep?: number };

const DEFAULT_KEEP = 50;
const SKIPPED = new Set(['preview']);
const DIGEST_FILE = 'digest';
const NAME = /^(\d+)-([a-z]+)$/;
const ID_SEPARATOR = ':';

async function treeOf(dir: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const found: string[] = [];
  for (const entry of entries) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory() && !SKIPPED.has(entry.name)) {
      found.push(...(await treeOf(join(dir, entry.name), path)));
      continue;
    }
    entry.isFile() && found.push(path);
  }

  return found.sort();
}

type Saved = { file: string; bytes: Buffer };

async function savedOf(dir: string): Promise<Saved[]> {
  const saved: Saved[] = [];
  for (const file of await treeOf(dir)) {
    const bytes = await readFile(join(dir, file)).catch(() => null);
    bytes && saved.push({ file, bytes });
  }

  return saved;
}

function digestOf(saved: Saved[]): string {
  const hash = createHash('sha1');
  saved.forEach(({ file, bytes }) => hash.update(file).update(bytes));

  return hash.digest('hex');
}

async function gitDirOf(root: string): Promise<string | null> {
  const dot = join(root, '.git');
  const info = await stat(dot).catch(() => null);
  if (info?.isDirectory()) {
    return dot;
  }
  if (!info) {
    return null;
  }
  const pointer = /^gitdir:\s*(.+)$/m.exec(await readFile(dot, 'utf8'));

  return pointer ? resolve(root, pointer[1].trim()) : null;
}

export function settingsBackup({ root, home, now = Date.now, keep = DEFAULT_KEEP }: Deps) {
  const settings = join(root, SETTINGS_DIR);
  let lastStamp = 0;
  const projectId = `${basename(root)}-${createHash('sha1').update(resolve(root)).digest('hex').slice(0, 8)}`;

  async function bases(): Promise<Record<Place, string | null>> {
    const git = await gitDirOf(root);

    return { [Place.Project]: git && join(git, 'feega-backup'), [Place.Home]: join(home, '.feega', 'backups', projectId) };
  }

  async function names(base: string): Promise<string[]> {
    return (await readdir(base).catch(() => [] as string[])).filter((name) => NAME.test(name)).sort();
  }

  async function prune(base: string) {
    const all = await names(base);
    await Promise.all(all.slice(0, Math.max(0, all.length - keep)).map((name) => rm(join(base, name), { recursive: true, force: true })));
  }

  async function copyTo(base: string, name: string, saved: Saved[], digest: string) {
    const target = join(base, name);
    for (const { file, bytes } of saved) {
      await writeAtomic(join(target, SETTINGS_DIR, file), bytes);
    }
    await writeAtomic(join(target, DIGEST_FILE), digest);
    await prune(base);
  }

  async function lastDigest(base: string): Promise<string | null> {
    const [latest] = (await names(base)).reverse();

    return latest ? readFile(join(base, latest, DIGEST_FILE), 'utf8').catch(() => null) : null;
  }

  async function snapshot(reason: Reason): Promise<void> {
    const saved = await savedOf(settings);
    if (!saved.length) {
      return;
    }
    const digest = digestOf(saved);
    lastStamp = Math.max(now(), lastStamp + 1);
    const name = `${lastStamp}-${reason}`;
    const places = Object.values(await bases()).filter((base): base is string => base !== null);
    for (const base of places) {
      if ((await lastDigest(base)) !== digest) {
        await copyTo(base, name, saved, digest).catch(() => undefined);
      }
    }
  }

  async function list(): Promise<Snapshot[]> {
    const found: Snapshot[] = [];
    for (const [place, base] of Object.entries(await bases()) as [Place, string | null][]) {
      if (!base) {
        continue;
      }
      for (const name of await names(base)) {
        const [, at, reason] = NAME.exec(name)!;
        const files = (await treeOf(join(base, name, SETTINGS_DIR))).length;
        found.push({ id: `${place}${ID_SEPARATOR}${name}`, place, at: Number(at), reason, files });
      }
    }

    return found.sort((a, b) => b.at - a.at);
  }

  async function restore(id: string): Promise<void> {
    const [place, name] = id.split(ID_SEPARATOR);
    const base = (await bases())[place as Place];
    if (!base || !NAME.test(name ?? '')) {
      throw new Error(`Unknown snapshot: ${id}`);
    }
    const source = resolve(base, name, SETTINGS_DIR);
    if (!source.startsWith(resolve(base) + sep)) {
      throw new Error(`Unknown snapshot: ${id}`);
    }
    const files = await treeOf(source);
    if (!files.length) {
      throw new Error(`Snapshot is empty: ${id}`);
    }
    await snapshot(Reason.Restore);
    for (const file of files) {
      await writeAtomic(join(settings, file), await readFile(join(source, file)));
    }
  }

  return { snapshot, list, restore };
}

export type SettingsBackup = ReturnType<typeof settingsBackup>;
