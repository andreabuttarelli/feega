import { copyFile, link, lstat, mkdir, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { plainName } from './plain-name';
import { overrideOf, overridesOf } from '../../../packages/source-map/src/variants-store';

const PREVIEW_DIR = join('.feega', 'preview');
const IGNORE_ALL = '*\n';
const IO_CONCURRENCY = 32;
const SKIPPED = new Set(['node_modules', '.next', '.git', '.feega', '.turbo', '.vercel']);
const COPIED = /(^|\/)(tsconfig[^/]*\.json|jsconfig\.json|package\.json|next-env\.d\.ts|next\.config\.[cm]?[jt]s)$/;
const KEPT = new Set(['.next', 'node_modules', '.gitignore']);

export const overlayDir = (root: string, id: string) => join(root, PREVIEW_DIR, plainName(id));

const same = async (from: string, to: string): Promise<boolean> => {
  const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);

  return b !== null && a.ino === b.ino && a.dev === b.dev;
};

async function runPooled<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  if (items.length === 0) {
    return;
  }

  let next = 0;
  const workers = Math.min(limit, items.length);

  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < items.length) {
        await work(items[next++]);
      }
    })
  );
}

async function walkFiles(root: string, skipped: ReadonlySet<string>): Promise<string[]> {
  const found: string[] = [];
  const pending: string[] = [''];
  let active = 0;

  return new Promise((resolve) => {
    const step = () => {
      while (active < IO_CONCURRENCY && pending.length > 0) {
        const dir = pending.pop()!;
        active += 1;
        void visit(dir);
      }

      if (active === 0 && pending.length === 0) {
        resolve(found);
      }
    };

    const visit = async (dir: string) => {
      try {
        const entries = await readdir(join(root, dir), { withFileTypes: true }).catch(() => []);
        for (const entry of entries) {
          if (skipped.has(entry.name)) {
            continue;
          }

          const rel = dir ? `${dir}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            pending.push(rel);
          } else if (entry.isFile()) {
            found.push(rel);
          }
        }
      } finally {
        active -= 1;
        step();
      }
    };

    step();
  });
}

function dirMaker(initial: string): (dir: string) => Promise<void> {
  const ready = new Set<string>([initial]);
  const inflight = new Map<string, Promise<void>>();

  return (dir: string) => {
    if (ready.has(dir)) {
      return Promise.resolve();
    }

    const existing = inflight.get(dir);
    if (existing) {
      return existing;
    }

    const made = mkdir(dir, { recursive: true })
      .then(() => {
        ready.add(dir);
      })
      .finally(() => {
        inflight.delete(dir);
      });

    inflight.set(dir, made);
    return made;
  };
}

async function present(target: string, text: string, ensureDir: (dir: string) => Promise<void>): Promise<void> {
  const info = await lstat(target).catch(() => null);
  await ensureDir(dirname(target));
  if (info !== null && info.nlink > 1) {
    await unlink(target);
  }
  if (info !== null && info.nlink === 1 && (await readFile(target, 'utf8').catch(() => null)) === text) {
    return;
  }
  await writeFile(target, text);
}

async function mirror(from: string, to: string, rel: string, ensureDir: (dir: string) => Promise<void>): Promise<void> {
  await ensureDir(dirname(to));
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

export async function syncOverlay(root: string, id: string): Promise<string> {
  const dir = overlayDir(root, id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(root, PREVIEW_DIR, '.gitignore'), IGNORE_ALL);

  const [project, overrides, current] = await Promise.all([walkFiles(root, SKIPPED), overridesOf(root, id), walkFiles(dir, KEPT)]);
  const overridden = new Set(overrides);
  const wanted = new Set([...project, ...overrides]);
  const ensureDir = dirMaker(dir);

  const stale = current.filter((rel) => !wanted.has(rel));
  await runPooled(stale, IO_CONCURRENCY, (rel) => rm(join(dir, rel), { force: true }));

  await runPooled([...wanted], IO_CONCURRENCY, async (rel) => {
    if (overridden.has(rel)) {
      await present(join(dir, rel), (await overrideOf(root, id, rel)) ?? '', ensureDir);
      return;
    }
    await mirror(join(root, rel), join(dir, rel), rel, ensureDir);
  });

  return dir;
}

export async function removeOverlay(root: string, id: string) {
  await rm(overlayDir(root, id), { recursive: true, force: true });
}
