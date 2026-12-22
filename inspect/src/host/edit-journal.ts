import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import type { Begun, Written } from './file-edits';
import { writeAtomic } from './settings-safe/atomic-write';

const REMEMBERED = 500;
const UNFINISHED = 20;

type Kept = { begun: Record<string, Begun>; done: string[] };

type Work = { write: () => Promise<unknown>; resume: (begun: Begun) => Promise<Written | null>; resumed: (out: Written) => Promise<unknown> };

const fresh = (): Kept => ({ begun: {}, done: [] });

function read(file: string): Kept {
  try {
    return { ...fresh(), ...JSON.parse(readFileSync(file, 'utf8')) };
  } catch {
    return fresh();
  }
}

function joined(first: Begun | undefined, next: Begun): Begun {
  if (!first) {
    return next;
  }
  const again = new Map(next.step.map((file) => [file.full, file]));
  const step = first.step.map((file) => ({ ...file, after: again.get(file.full)?.after ?? file.after }));

  return { what: first.what, step: [...step, ...next.step.filter((file) => !first.step.some((one) => one.full === file.full))] };
}

export function editJournal(file?: string) {
  const writing = new AsyncLocalStorage<string>();
  const kept = file ? read(file) : fresh();
  const save = async () => void (file && (await writeAtomic(file, JSON.stringify(kept))));

  const finish = async (id: string) => {
    delete kept.begun[id];
    kept.done = [...kept.done, id].slice(-REMEMBERED);
    await save();
  };

  return {
    async begin(begun: Begun) {
      const id = writing.getStore();
      if (id === undefined) {
        return;
      }
      const { [id]: first, ...others } = kept.begun;
      kept.begun = Object.fromEntries([...Object.entries(others).slice(1 - UNFINISHED), [id, joined(first, begun)]]);
      await save();
    },

    async once(id: string, { write, resume, resumed }: Work) {
      if (kept.done.includes(id)) {
        return;
      }
      const begun = kept.begun[id];
      const out = begun ? await resume(begun) : null;
      try {
        await (out ? resumed(out) : writing.run(id, write));
      } finally {
        await finish(id);
      }
    }
  };
}
