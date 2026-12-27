import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { buildFromDisk } from '../flow-map/build';
import { ToView, type ViewMessage } from '../messages';
import type { GitRun } from './git-panel';
import { parseStatus } from './git-status';

const SEEN_FILE = 'flow-map-seen.json';
const HASH_LENGTH = 16;
const SAME_LOOK_MS = 30 * 60 * 1000;

type Seen = { lastLook: number | null; opened: string[] };

export type FlowMapHostDeps = { root: () => string; post: (message: ViewMessage) => void | Promise<unknown>; cacheDir?: string; git?: GitRun };

const STATUS_ARGS = ['-c', 'core.quotepath=off', 'status', '--porcelain=v2', '-z', '--untracked-files=all', '--', '.'];

export async function dirtyFiles(run: GitRun): Promise<string[] | null> {
  const status = await run(STATUS_ARGS).catch(() => null);

  return status && status.code === 0 ? parseStatus(status.out).paths : null;
}

export function flowMapHost({ root, post, cacheDir, git }: FlowMapHostDeps) {
  const seenFile = () => (cacheDir ? join(cacheDir, SEEN_FILE.replace('.json', `-${createHash('sha256').update(root()).digest('hex').slice(0, HASH_LENGTH)}.json`)) : null);

  const readSeen = async (): Promise<Seen> => {
    const file = seenFile();
    const raw = file ? await readFile(file, 'utf8').catch(() => '') : '';

    try {
      return raw === '' ? { lastLook: null, opened: [] } : (JSON.parse(raw) as Seen);
    } catch {
      return { lastLook: null, opened: [] };
    }
  };

  const writeSeen = async (seen: Seen) => {
    const file = seenFile();
    if (file) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(seen));
    }
  };

  return {
    async show() {
      const seen = await readSeen();
      const map = await buildFromDisk(root(), { project: root().split('/').pop() ?? '', lastLook: seen.lastLook, opened: cacheDir ? seen.opened : null, dirty: git ? await dirtyFiles(git) : null });
      await post({ kind: ToView.FlowMap, map });
      const fresh = seen.lastLook !== null && Date.now() - seen.lastLook < SAME_LOOK_MS;
      fresh || (await writeSeen({ ...seen, lastLook: Date.now() }));
    },
    async opened(route: string) {
      const seen = await readSeen();
      await writeSeen({ ...seen, opened: [...new Set([...seen.opened, route])] });
    }
  };
}
