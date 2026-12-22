import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LayerNode } from '../messages';

const HASH_LENGTH = 24;
const FOLDER = 'board-views';
const SUFFIX = '.json';
const KEEP_LIMIT = 400;

export type ViewEntry = { board: string; id: string; content: string; image?: string; tree?: LayerNode[]; stamp?: string };

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, HASH_LENGTH);

const isEntry = (raw: unknown): raw is ViewEntry => {
  const one = raw as Partial<ViewEntry> | null;

  return typeof one === 'object' && one !== null && typeof one.board === 'string' && typeof one.id === 'string' && typeof one.content === 'string';
};

export function boardViewsCache({ dir, root }: { dir: string; root: string }) {
  const folder = join(dir, hashOf(root), FOLDER);
  const fileOf = (board: string, id: string) => join(folder, `${hashOf(`${board}\0${id}`)}${SUFFIX}`);

  async function read(file: string): Promise<ViewEntry | null> {
    try {
      const raw: unknown = JSON.parse(await readFile(file, 'utf8'));

      return isEntry(raw) ? raw : null;
    } catch {
      return null;
    }
  }

  async function prune() {
    const names = (await readdir(folder).catch(() => [] as string[])).filter((name) => name.endsWith(SUFFIX));
    const found = await Promise.all(names.map(async (name) => ({ name, at: (await stat(join(folder, name)).catch(() => null))?.mtimeMs ?? 0 })));
    await Promise.all(found.sort((a, b) => b.at - a.at).slice(KEEP_LIMIT).map(({ name }) => rm(join(folder, name), { force: true })));
  }

  return {
    async save(entry: ViewEntry) {
      await mkdir(folder, { recursive: true });
      const file = fileOf(entry.board, entry.id);
      const before = await read(file);
      const kept = before?.content === entry.content ? before : null;
      const merged: ViewEntry = { board: entry.board, id: entry.id, content: entry.content, image: entry.image ?? kept?.image, tree: entry.tree ?? kept?.tree, stamp: entry.stamp ?? kept?.stamp };
      const temp = `${file}.${process.pid}.tmp`;
      await writeFile(temp, JSON.stringify(merged));
      await rename(temp, file);
      await prune();
    },
    async load(board: string): Promise<ViewEntry[]> {
      const names = (await readdir(folder).catch(() => [] as string[])).filter((name) => name.endsWith(SUFFIX));
      const all = await Promise.all(names.map((name) => read(join(folder, name))));

      return all.filter((one): one is ViewEntry => one !== null && one.board === board);
    }
  };
}
