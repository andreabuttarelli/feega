import { useEffect, useState } from 'react';
import { persisted } from '../persisted';
import type { Looks } from '../../../packages/faces/src';
import { looksFor, readLooks } from '../state/read-looks';

const KEY = 'feega.project-faces';

let shared: Looks | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const load = (): Promise<void> => {
  loading ??= readLooks(() => persisted.get(KEY)).then((read) => {
    shared = read;
    listeners.forEach((listener) => listener());
  });

  return loading;
};

const save = (looks: Looks): void => void persisted.set(KEY, JSON.stringify(looks)).catch(() => undefined);

export function useLooks(projects: string[]): Looks {
  const [, refresh] = useState(0);

  useEffect(() => {
    const again = () => refresh((count) => count + 1);
    listeners.add(again);
    void load();

    return () => void listeners.delete(again);
  }, []);

  const next = looksFor(shared, projects);

  useEffect(() => {
    void load().then(() => {
      const settled = looksFor(shared, projects);
      if (Object.keys(settled).length === Object.keys(shared ?? {}).length) {
        return;
      }

      shared = settled;
      save(settled);
    });
  });

  return next;
}
