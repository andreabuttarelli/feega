import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app-state';
import { connectionTo, useAttach } from '../start/use-attach';
import { Result, openCloud, realClock } from './open';

export type Line = { id: string; line: string };

export function useOpenCloud() {
  const { api, setProject } = useApp();
  const { attach, note } = useAttach();
  const [line, setLine] = useState<Line | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (note) {
      setLine((shown) => (shown ? { id: shown.id, line: note } : shown));
    }
  }, [note]);

  const open = async (project: { id: string; name: string }) => {
    const current = api();
    if (!current) {
      router.push('/login');

      return;
    }

    if (busy.current) {
      return;
    }

    busy.current = true;
    setLine({ id: project.id, line: '' });
    try {
      const outcome = await openCloud({ api: current, projectId: project.id, say: (text) => setLine({ id: project.id, line: text }), clock: realClock });
      if (outcome.result === Result.NeedsPlan) {
        setLine(null);
        router.push('/paywall');

        return;
      }

      if (outcome.result === Result.Ready) {
        setLine(null);
        setProject(project.name);
        await attach(connectionTo(outcome.host));

        return;
      }

      setLine({ id: project.id, line: outcome.line });
    } finally {
      busy.current = false;
    }
  };

  return { open, line };
}
