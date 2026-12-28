import { useEffect, useRef, useState } from 'react';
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

export function useLooks(projects: string[]): Looks {
  const [stored, setStored] = useState<Looks | null>(null);
  const saved = useRef('');

  useEffect(() => {
    void persisted.get(KEY).then((raw) => {
      saved.current = raw ?? '';
      setStored(parsed(raw));
    });
  }, []);

  const looks = stored === null ? null : withLooks(stored, projects);
  const text = looks === null ? '' : JSON.stringify(looks);

  useEffect(() => {
    if (looks === null || text === saved.current) {
      return;
    }

    saved.current = text;
    setStored(looks);
    void persisted.set(KEY, text);
  }, [looks, text]);

  return looks ?? {};
}
