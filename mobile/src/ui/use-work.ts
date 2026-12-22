import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Stop, startedAt, workAcross, type Working } from '../state/background';
import type { Run } from '../state/runs';
import { whoOf } from '../state/who';
import { useTransport } from '../transport/context';
import type { Subagent, Thread } from '../transport/types';
import { useRoster } from './use-crew';

export function useRuns(): Run[] {
  const transport = useTransport();
  const [runs, setRuns] = useState<Run[]>([]);

  useEffect(() => transport.runs(setRuns), [transport]);

  return runs;
}

export function useWork(threads: Thread[], active: string | null): { items: Working[]; runs: Run[] } {
  const transport = useTransport();
  const runs = useRuns();
  const { roster } = useRoster();
  const [subagents, setSubagents] = useState<Subagent[]>([]);

  useEffect(() => transport.subagents(setSubagents), [transport]);

  const seen = useRef(new Map<string, number>());
  const items = useMemo(
    () => startedAt(workAcross({ subagents, threads, runs, nameOf: (thread) => whoOf(thread, roster).name, active }), seen.current, Date.now()),
    [subagents, threads, runs, roster, active]
  );

  return { items, runs };
}

export function useWorkActions(): { open: (item: Working) => void; stop: (item: Working) => Promise<void> } {
  const transport = useTransport();

  return {
    open: (item) => (item.chat ? router.push(`/thread/${item.chat}`) : router.push({ pathname: '/run/[id]', params: { id: item.run! } })),
    stop: (item) => (item.stop === Stop.Run ? transport.discardRun(item.ref) : transport.stop(item.chat!))
  };
}
