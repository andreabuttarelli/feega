import { useEffect, useState } from 'react';
import { persisted } from '../persisted';
import { withLooks, type Looks } from '../state/project-face';

const KEY = 'feega.project-faces';

const parsed = (raw: string | null): Looks => {
  try {
    return raw ? (JSON.parse(raw) as Looks) : {};
  } catch {
    return {};
  }
};

let shared: Looks | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const load = (): Promise<void> => {
  loading ??= persisted.get(KEY).then((raw) => {
    shared = parsed(raw);
    listeners.forEach((listener) => listener());
  });

  return loading;
};

export function useLooks(projects: string[]): Looks {
  const [, refresh] = useState(0);

  useEffect(() => {
    const again = () => refresh((count) => count + 1);
    listeners.add(again);
    void load();

    return () => void listeners.delete(again);
  }, []);

  const next = shared === null ? null : withLooks(shared, projects);

  useEffect(() => {
    if (next === null || shared === null || Object.keys(next).length === Object.keys(shared).length) {
      return;
    }

    shared = next;
    void persisted.set(KEY, JSON.stringify(next));
    listeners.forEach((listener) => listener());
  });

  return next ?? {};
}
