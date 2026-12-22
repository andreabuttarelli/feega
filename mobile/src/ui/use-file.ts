import { useCallback, useEffect, useState } from 'react';
import { files } from '../state/file-cache';
import { useTransport } from '../transport/context';
import type { FileView } from '../transport/types';

export enum Load {
  Loading = 'loading',
  Shown = 'shown',
  Failed = 'failed'
}

export type Loaded = { load: Load.Loading } | { load: Load.Shown; view: Extract<FileView, { ok: true }> } | { load: Load.Failed; reason: string; private: boolean };

export function useFile(chat: string, path: string, line?: number): { loaded: Loaded; retry: () => void } {
  const transport = useTransport();
  const [loaded, setLoaded] = useState<Loaded>({ load: Load.Loading });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setLoaded({ load: Load.Loading });
    files.get(chat, path, () => transport.file(chat, path, line)).then(
      (view) => current && setLoaded(view.ok ? { load: Load.Shown, view } : { load: Load.Failed, reason: view.reason, private: view.private === true }),
      (error: Error) => current && setLoaded({ load: Load.Failed, reason: error.message, private: false })
    );

    return () => {
      current = false;
    };
  }, [transport, chat, path, line, attempt]);

  return { loaded, retry: useCallback(() => setAttempt((count) => count + 1), []) };
}
