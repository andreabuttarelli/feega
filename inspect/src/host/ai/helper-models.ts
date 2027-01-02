import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Failure, Ready, SavedProbes } from './provider-probes';

const DIR = join('.config', 'feega', 'helper-models');
const EXT = '.json';

type Entry = { ready?: Ready; failed?: Failure };

const isEntry = (raw: unknown): raw is Entry => {
  const one = raw as Entry | null;

  return typeof one === 'object' && one !== null && (typeof one.ready?.at === 'number' || typeof one.failed?.at === 'number');
};

export function fileProbes(home: string): { load: () => SavedProbes; save: (saved: SavedProbes) => void } {
  const dir = join(home, DIR);
  const fileOf = (id: string) => join(dir, `${encodeURIComponent(id)}${EXT}`);
  const last = new Map<string, string>();

  const load = (): SavedProbes => {
    const saved: SavedProbes = { ready: {}, failed: {} };
    const names = (() => {
      try {
        return readdirSync(dir);
      } catch {
        return [];
      }
    })();
    last.clear();
    for (const name of names) {
      if (!name.endsWith(EXT)) {
        continue;
      }
      try {
        const id = decodeURIComponent(name.slice(0, -EXT.length));
        const entry: unknown = JSON.parse(readFileSync(join(dir, name), 'utf8'));
        if (!isEntry(entry)) {
          continue;
        }
        const text = JSON.stringify(entry.ready ? { ready: entry.ready } : { failed: entry.failed });
        last.set(id, text);
        if (entry.ready) {
          saved.ready[id] = entry.ready;
        } else if (entry.failed) {
          saved.failed[id] = entry.failed;
        }
      } catch {
        continue;
      }
    }

    return saved;
  };

  const write = (id: string, entry: Entry) => {
    const file = fileOf(id);
    const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(temp, JSON.stringify(entry));
      renameSync(temp, file);
    } catch {
      rmSync(temp, { force: true });
    }
  };

  const save = (saved: SavedProbes) => {
    const ids = new Set([...Object.keys(saved.ready), ...Object.keys(saved.failed)]);
    for (const id of ids) {
      const ready = saved.ready[id];
      const entry = ready ? { ready } : { failed: saved.failed[id] };
      const text = JSON.stringify(entry);
      if (last.get(id) === text) {
        continue;
      }
      write(id, entry);
      last.set(id, text);
    }
    for (const id of [...last.keys()]) {
      if (!ids.has(id)) {
        rmSync(fileOf(id), { force: true });
        last.delete(id);
      }
    }
  };

  return { load, save };
}
