import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize, sep } from 'node:path';
import { mergeThreeWay } from './three-way.ts';

export const VARIANTS_DIR = join('.feega', 'variants');
const MANIFEST = 'manifest.json';
export const FILES_DIR = 'files';
const BASES_DIR = 'base';
const IGNORE = '.gitignore';
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;
const ID_MAX = 40;
const FALLBACK_ID = 'variant';

export enum VariantError {
  BadId = 'bad variant id',
  OutsideProject = 'file is outside the project',
  Unknown = 'unknown variant'
}

export type Manifest = { id: string; name: string; routes: string[]; base: Record<string, string | null>; createdAt: number; shared: boolean; unsure?: string[] };

export type PlanChange = { path: string; before: string; after: string };

export type Plan = { ok: true; changes: PlanChange[] } | { ok: false; conflicts: string[] };

export const staleReason = (conflicts: string[]) => `${conflicts.join(', ')} changed since this variant began. Discard the variant or redo it on the new page.`;

const hashOf = (text: string | null) => (text === null ? null : createHash('sha1').update(text).digest('hex'));

const dirOf = (root: string, id: string) => {
  if (!ID_PATTERN.test(id)) {
    throw new Error(VariantError.BadId);
  }

  return join(root, VARIANTS_DIR, id);
};

const cleanFile = (file: string) => {
  const clean = normalize(file);
  if (isAbsolute(clean) || clean === '..' || clean.startsWith(`..${sep}`)) {
    throw new Error(VariantError.OutsideProject);
  }

  return clean.split(sep).join('/');
};

const read = (path: string) => readFile(path, 'utf8').catch(() => null);

const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, ID_MAX) || FALLBACK_ID;

async function manifestOf(root: string, id: string): Promise<Manifest | null> {
  const text = await read(join(dirOf(root, id), MANIFEST));
  if (text === null) {
    return null;
  }
  const parsed = JSON.parse(text) as Manifest;

  return { ...parsed, id, shared: parsed.shared === true };
}

const saveManifest = async (root: string, manifest: Manifest) => writeFile(join(dirOf(root, manifest.id), MANIFEST), JSON.stringify(manifest, null, 2));

async function readAll(root: string, ids: string[]): Promise<Manifest[]> {
  const found = await Promise.all(ids.filter((id) => ID_PATTERN.test(id)).map((id) => manifestOf(root, id).catch(() => null)));

  return found.filter((m): m is Manifest => m !== null).sort((a, b) => a.createdAt - b.createdAt);
}

async function syncIgnore(root: string, manifests: Manifest[]): Promise<void> {
  const wanted = manifests.filter((m) => !m.shared).map((m) => `/${m.id}/\n`).join('');
  const file = join(root, VARIANTS_DIR, IGNORE);
  if ((await read(file)) !== wanted) {
    await writeFile(file, wanted);
  }
}

export async function listVariants(root: string): Promise<Manifest[]> {
  const ids = await readdir(join(root, VARIANTS_DIR)).catch(() => null);
  if (ids === null) {
    return [];
  }
  const manifests = await readAll(root, ids);
  await syncIgnore(root, manifests);

  return manifests;
}

export async function setShared(root: string, id: string, shared: boolean): Promise<Manifest> {
  const manifest = await manifestOf(root, id);
  if (!manifest) {
    throw new Error(VariantError.Unknown);
  }
  const next = { ...manifest, shared };
  await saveManifest(root, next);
  await listVariants(root);

  return next;
}

const turns = new Map<string, Promise<unknown>>();

function inTurn<T>(root: string, run: () => Promise<T>): Promise<T> {
  const next = (turns.get(root) ?? Promise.resolve()).then(run, run);
  turns.set(root, next.catch(() => undefined));

  return next;
}

export const createVariant = (root: string, wanted: { name: string; routes: string[]; shared?: boolean }): Promise<Manifest> => inTurn(root, () => create(root, wanted));

export const writeOverride = (root: string, id: string, file: string, content: string): Promise<void> => inTurn(root, () => write(root, id, file, content));

async function create(root: string, { name, routes, shared = false }: { name: string; routes: string[]; shared?: boolean }): Promise<Manifest> {
  const taken = new Set((await listVariants(root)).map((m) => m.id));
  const slug = slugOf(name);
  let id = slug;
  for (let n = 2; taken.has(id); n++) {
    id = `${slug}-${n}`;
  }

  const manifest: Manifest = { id, name, routes, base: {}, createdAt: Date.now(), shared };
  await mkdir(join(dirOf(root, id), FILES_DIR), { recursive: true });
  await saveManifest(root, manifest);
  await listVariants(root);

  return manifest;
}

export async function overrideOf(root: string, id: string, file: string): Promise<string | null> {
  if (!ID_PATTERN.test(id)) {
    return null;
  }

  return read(join(dirOf(root, id), FILES_DIR, cleanFile(file)));
}

export async function overridesOf(root: string, id: string): Promise<string[]> {
  const base = join(dirOf(root, id), FILES_DIR);
  const entries = await readdir(base, { recursive: true, withFileTypes: true }).catch(() => []);

  return entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(base.length + 1).split(sep).join('/')).sort();
}

async function write(root: string, id: string, file: string, content: string): Promise<void> {
  const clean = cleanFile(file);
  const manifest = await manifestOf(root, id);
  if (!manifest) {
    throw new Error(VariantError.Unknown);
  }
  if (!(clean in manifest.base)) {
    const began = await read(join(root, clean));
    const moved = Math.floor((await stat(join(root, clean)).catch(() => null))?.mtimeMs ?? 0) > manifest.createdAt;
    await saveManifest(root, { ...manifest, base: { ...manifest.base, [clean]: hashOf(began) }, unsure: moved ? [...(manifest.unsure ?? []), clean] : manifest.unsure });
    await keepBase(root, id, clean, began);
  }

  const target = join(dirOf(root, id), FILES_DIR, clean);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

async function keepBase(root: string, id: string, file: string, text: string | null): Promise<void> {
  const target = join(dirOf(root, id), BASES_DIR, file);
  if (text === null) {
    await rm(target, { force: true });

    return;
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, text);
}

export async function removeOverride(root: string, id: string, file: string): Promise<void> {
  await rm(join(dirOf(root, id), FILES_DIR, cleanFile(file)), { force: true });
}

export async function discardVariant(root: string, id: string): Promise<void> {
  await rm(dirOf(root, id), { recursive: true, force: true });
  await listVariants(root);
}

async function baseOf(root: string, id: string, file: string, hash: string | null): Promise<string | null> {
  const text = await read(join(dirOf(root, id), BASES_DIR, file));

  return text !== null && hash !== null && hashOf(text) === hash ? text : null;
}

async function carryOnto(root: string, manifest: Manifest, file: string): Promise<boolean> {
  const current = await read(join(root, file));
  const began = manifest.base[file] ?? null;
  if (manifest.unsure?.includes(file)) {
    return current !== null && current === (await overrideOf(root, manifest.id, file));
  }
  if (hashOf(current) === began) {
    return true;
  }

  const variant = await overrideOf(root, manifest.id, file);
  if (current !== null && current === variant) {
    return true;
  }
  const base = await baseOf(root, manifest.id, file, began);
  if (current === null || variant === null || base === null) {
    return false;
  }

  const merged = await mergeThreeWay(current, base, variant);
  if (merged === null) {
    return false;
  }

  await writeFile(join(dirOf(root, manifest.id), FILES_DIR, file), merged);
  await keepBase(root, manifest.id, file, current);
  manifest.base[file] = hashOf(current);

  return true;
}

export async function carryVariant(root: string, id: string): Promise<string[]> {
  const manifest = await manifestOf(root, id);
  if (!manifest) {
    throw new Error(VariantError.Unknown);
  }

  const before = JSON.stringify(manifest.base);
  const files = await overridesOf(root, id);
  const carried = await Promise.all(files.map((file) => carryOnto(root, manifest, file)));
  if (JSON.stringify(manifest.base) !== before) {
    await saveManifest(root, manifest);
  }

  return files.filter((_, i) => !carried[i]);
}

export async function applyPlan(root: string, id: string): Promise<Plan> {
  const conflicts = await carryVariant(root, id);
  if (conflicts.length) {
    return { ok: false, conflicts };
  }

  const files = await overridesOf(root, id);
  const current = await Promise.all(files.map((file) => read(join(root, file))));
  const after = await Promise.all(files.map((file) => overrideOf(root, id, file)));

  return { ok: true, changes: files.map((path, i) => ({ path, before: current[i] ?? '', after: after[i] ?? '' })).filter((c) => c.before !== c.after) };
}
