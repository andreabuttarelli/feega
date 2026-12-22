import { copyFile, link, lstat, mkdir, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join, sep } from 'node:path';
import { overrideOf, overridesOf } from '../../../packages/source-map/src/variants-store';

const PREVIEW_DIR = join('.feega', 'preview');
const IGNORE_ALL = '*\n';
const SKIPPED = new Set(['node_modules', '.next', '.git', '.feega', '.turbo', '.vercel']);
const COPIED = /(^|\/)(tsconfig[^/]*\.json|jsconfig\.json|package\.json|next-env\.d\.ts|next\.config\.[cm]?[jt]s)$/;
const KEPT = new Set(['.next', 'node_modules', '.gitignore']);

export const overlayDir = (root: string, id: string) => join(root, PREVIEW_DIR, id);

const same = async (from: string, to: string): Promise<boolean> => {
  const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);

  return b !== null && a.ino === b.ino && a.dev === b.dev;
};

async function filesOf(root: string, dir = ''): Promise<string[]> {
  const entries = await readdir(join(root, dir), { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((e) => {
      const path = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) {
        return SKIPPED.has(e.name) ? [] : filesOf(root, path);
      }

      return e.isFile() ? [path] : [];
    })
  );

  return nested.flat();
}

async function present(target: string, text: string): Promise<void> {
  const info = await lstat(target).catch(() => null);
  await mkdir(dirname(target), { recursive: true });
  if (info !== null && info.nlink > 1) {
    await unlink(target);
  }
  if (info !== null && info.nlink === 1 && (await readFile(target, 'utf8').catch(() => null)) === text) {
    return;
  }
  await writeFile(target, text);
}

async function mirror(from: string, to: string, rel: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true });
  if (COPIED.test(rel)) {
    await rm(to, { force: true });
    await copyFile(from, to);
    return;
  }
  if (await same(from, to)) {
    return;
  }
  await rm(to, { force: true });
  await link(from, to).catch(() => copyFile(from, to));
}

async function overlayFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);

  return entries
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(dir.length + 1).split(sep).join('/'))
    .filter((rel) => !rel.split('/').some((part) => KEPT.has(part)));
}

export async function syncOverlay(root: string, id: string): Promise<string> {
  const dir = overlayDir(root, id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(root, PREVIEW_DIR, '.gitignore'), IGNORE_ALL);

  const [project, overrides, current] = await Promise.all([filesOf(root), overridesOf(root, id), overlayFiles(dir)]);
  const overridden = new Set(overrides);
  const wanted = new Set([...project, ...overrides]);

  await Promise.all(current.filter((rel) => !wanted.has(rel)).map((rel) => rm(join(dir, rel), { force: true })));
  await Promise.all(
    [...wanted].map(async (rel) => {
      if (overridden.has(rel)) {
        await present(join(dir, rel), (await overrideOf(root, id, rel)) ?? '');
        return;
      }
      await mirror(join(root, rel), join(dir, rel), rel);
    })
  );

  return dir;
}

const ownFolder = (id: string) => id !== '' && id !== '.' && id !== '..' && basename(id) === id;

export async function removeOverlay(root: string, id: string) {
  if (!ownFolder(id)) {
    throw new Error(`"${id}" is not a preview folder name.`);
  }

  await rm(overlayDir(root, id), { recursive: true, force: true });
}
